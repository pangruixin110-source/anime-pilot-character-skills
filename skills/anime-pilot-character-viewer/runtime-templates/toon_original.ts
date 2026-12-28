import * as THREE from "three";
import { KEY, light } from "./world/light";

export type PartRole = "face" | "skin" | "hair" | "socks" | "pupil" | "outfit";

const ORTHO_PIXEL = { value: 0.0 };

export function updateToonOriginal(camera: THREE.Camera, viewportHeight = 1080): void {
    if (camera instanceof THREE.OrthographicCamera) {
        ORTHO_PIXEL.value = Math.abs(camera.top - camera.bottom) / Math.max(viewportHeight, 1);
        light.uPixel.value = 0.001;
    } else if (camera instanceof THREE.PerspectiveCamera) {
        ORTHO_PIXEL.value = 0.0;
        light.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(viewportHeight, 1);
    }
}

export interface OfficialMaps {
    bodyLm: THREE.Texture;
    body01Lm: THREE.Texture;
    hairLm: THREE.Texture;
    matcapGold: THREE.Texture;
}

/**
 * Anime-Pilot × HoyoToon Cel-Shading Shader (NoToneMapping for crisp, vibrant 2D anime colors!).
 * Uses Sandrone's real official Lightmap (R=metallic/spec, G=AO shadow, B=spec power) + Eff_Matcap_047 gold shine
 * + UV0/UV1 double-sided crimson coat-tail lining + real-time directional shadow reception!
 */
export function makeAnimePilotHoyoToon(
    srcMat: THREE.MeshStandardMaterial,
    role: PartRole,
    hasMorphTargets: boolean,
    useBackUv: boolean,
    lmTex: THREE.Texture | null,
    matcapGold: THREE.Texture,
): THREE.ShaderMaterial {
    const mapTex = srcMat.map || null;
    if (mapTex) {
        mapTex.colorSpace = THREE.SRGBColorSpace;
        mapTex.anisotropy = 8;
        mapTex.needsUpdate = true;
    }

    const isFace = role === "face" ? 1.0 : 0.0;
    const isSkin = role === "skin" ? 1.0 : 0.0;
    const isHair = role === "hair" ? 1.0 : 0.0;
    const isSocks = role === "socks" ? 1.0 : 0.0;
    const isPupil = role === "pupil" ? 1.0 : 0.0;

    // Anime-pilot high-saturation colored shadow tints (warm rosy skin, lavender white cloth, deep indigo darks)
    const shadeTint =
        role === "face" || role === "skin"
            ? new THREE.Color(0.93, 0.77, 0.74)
            : role === "socks"
            ? new THREE.Color(0.75, 0.77, 0.88)
            : role === "hair"
            ? new THREE.Color(0.68, 0.62, 0.68)
            : new THREE.Color(0.64, 0.62, 0.77);

    const mat = new THREE.ShaderMaterial({
        uniforms: {
            ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
            uMap: { value: mapTex },
            uHasMap: { value: mapTex ? 1.0 : 0.0 },
            uLm: { value: lmTex },
            uHasLm: { value: lmTex ? 1.0 : 0.0 },
            uMatcap: { value: matcapGold },
            uBaseColor: { value: srcMat.color ? srcMat.color.clone() : new THREE.Color(1, 1, 1) },
            uKey: { value: KEY.clone() },
            uShadeTint: { value: shadeTint },
            uIsFace: { value: isFace },
            uIsSkin: { value: isSkin },
            uIsHair: { value: isHair },
            uIsSocks: { value: isSocks },
            uIsPupil: { value: isPupil },
            uUseBackUv: { value: useBackUv ? 1.0 : 0.0 },
        },
        lights: true,
        side: role === "skin" ? THREE.FrontSide : THREE.DoubleSide,
        vertexShader: `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <lights_pars_begin>
#include <shadowmap_pars_vertex>
${useBackUv ? "attribute vec2 uv1;\nvarying vec2 vUv1;" : ""}
varying vec2 vUv;
varying vec3 vN;
varying vec3 vViewN;
varying vec3 vWorld;
void main() {
    vUv = uv;
    ${useBackUv ? "vUv1 = uv1;" : ""}
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
    vWorld = worldPosition.xyz;
    vN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
    vec3 transformedNormal = normalize((viewMatrix * vec4(vN, 0.0)).xyz);
    vViewN = transformedNormal;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
    #include <shadowmap_vertex>
}
`,
        fragmentShader: `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D uMap;
uniform float uHasMap;
uniform sampler2D uLm;
uniform float uHasLm;
uniform sampler2D uMatcap;
uniform vec3 uBaseColor;
uniform vec3 uKey;
uniform vec3 uShadeTint;
uniform float uIsFace;
uniform float uIsSkin;
uniform float uIsHair;
uniform float uIsSocks;
uniform float uIsPupil;
uniform float uUseBackUv;
varying vec2 vUv;
${useBackUv ? "varying vec2 vUv1;" : ""}
varying vec3 vN;
varying vec3 vViewN;
varying vec3 vWorld;
void main() {
    vec2 sampleUv = ${useBackUv ? "(uUseBackUv > 0.5 && !gl_FrontFacing) ? vUv1 : vUv" : "vUv"};
    vec4 tex = uHasMap > 0.5 ? texture2D(uMap, sampleUv) : vec4(uBaseColor, 1.0);
    vec3 albedo = tex.rgb;
    if (uIsSkin > 0.5) {
        albedo = vec3(0.955, 0.835, 0.785);
    }

    vec4 lm = uHasLm > 0.5 ? texture2D(uLm, sampleUv) : vec4(0.0, 0.55, 0.0, 0.0);
    float metalMask = uHasLm > 0.5 ? smoothstep(0.58, 0.85, lm.r) * (1.0 - uIsHair) * (1.0 - uIsSocks) : 0.0;
    float ao = uHasLm > 0.5 ? lm.g : 0.55;
    float specMask = uHasLm > 0.5 ? lm.b : 0.0;

    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 vn = normalize(gl_FrontFacing ? vViewN : -vViewN);
    vec3 v = normalize(cameraPosition - vWorld);
    float ndl = dot(n, uKey) * 0.5 + 0.5;
    float ndv = max(0.0, dot(n, v));

    // Anime-pilot crisp 2-tone cel ramp merged with real-time directional shadow mask
    float soft = mix(0.022, 0.14, max(uIsSocks, uIsFace));
    float bias = (ao - 0.5) * 0.35 * (1.0 - uIsFace);
    float lit = smoothstep(0.49 - soft, 0.49 + soft, ndl + bias);
    float shadow = mix(1.0, smoothstep(0.18, 0.82, getShadowMask()), 0.78 * (1.0 - uIsFace) * (1.0 - uIsPupil));
    lit *= shadow;
    if (uIsPupil > 0.5) lit = 1.0;
    if (uIsFace > 0.5) lit = mix(0.88, 1.0, lit);

    float dark = smoothstep(0.32, 0.08, dot(albedo, vec3(0.2126, 0.7152, 0.0722)));
    vec3 shade = mix(uShadeTint, vec3(0.48, 0.49, 0.64), dark * (1.0 - uIsSkin) * (1.0 - uIsFace));
    vec3 c = albedo * mix(shade, vec3(1.04, 1.025, 1.01), lit);

    // Official Genshin Gold Metallic Matcap reflection (Eff_Matcap_047 via Lightmap.R!)
    if (metalMask > 0.01) {
        vec2 mcUv = vn.xy * 0.48 + 0.5;
        vec3 mc = texture2D(uMatcap, mcUv).rgb;
        c = mix(c, albedo * (0.65 + mc * 1.45) + vec3(0.18, 0.14, 0.05) * smoothstep(0.55, 0.92, mc.r), metalMask * 0.78);
    }

    // Crisp specular highlight on glossy shoes, rubies, satin & silk stockings
    vec3 h = normalize(v + uKey);
    float ndh = max(0.0, dot(n, h));
    if (specMask > 0.08 && uIsHair < 0.5) {
        c += (albedo * 0.55 + vec3(0.10)) * smoothstep(0.84, 0.94, ndh) * specMask * (0.35 + 0.65 * lit);
    }

    // HoyoToon silk-stocking dual-layer soft sheen
    if (uIsSocks > 0.5) {
        c += vec3(0.94, 0.96, 1.0) * (pow(ndv, 1.7) * 0.10 + smoothstep(0.58, 0.92, 1.0 - ndv) * 0.06);
    }

    // Crisp anime-pilot style hair angel-ring highlight band
    if (uIsHair > 0.5) {
        float band = smoothstep(0.76, 0.88, 1.0 - abs(ndh - 0.86) * 4.8);
        float crown = smoothstep(1.30, 1.48, vWorld.y) * smoothstep(1.66, 1.54, vWorld.y);
        c += (albedo * 0.45 + vec3(0.08, 0.07, 0.06)) * band * crown * (0.45 + 0.55 * lit);
    }

    // Subtle crisp rim light separating dark outfit from studio background
    float edge = smoothstep(0.64, 0.84, 1.0 - ndv) * (1.0 - uIsFace) * (1.0 - uIsPupil);
    c += (albedo * 0.16 + vec3(0.025, 0.028, 0.042) * dark) * edge * (0.4 + 0.6 * lit);

    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
}
`,
    });
    if (hasMorphTargets) (mat as any).morphTargets = true;
    return mat;
}

export function makeAnimePilotInk(role: PartRole, hasMorphTargets: boolean): THREE.ShaderMaterial {
    const color =
        role === "face" || role === "skin"
            ? new THREE.Color(0.24, 0.12, 0.11)
            : role === "socks"
            ? new THREE.Color(0.24, 0.25, 0.34)
            : new THREE.Color(0.045, 0.042, 0.065);
    const widthScale = role === "face" ? 0.95 : role === "socks" ? 1.05 : 1.35;

    const mat = new THREE.ShaderMaterial({
        uniforms: {
            uPixel: light.uPixel,
            uOrtho: ORTHO_PIXEL,
            uColor: { value: color },
            uWidth: { value: widthScale },
        },
        side: THREE.BackSide,
        vertexShader: `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float uPixel;
uniform float uOrtho;
uniform float uWidth;
void main() {
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
    vec3 n = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
    float far = distance(cameraPosition, worldPos.xyz);
    float px = uOrtho > 0.0 ? uOrtho : far * uPixel;
    worldPos.xyz += n * clamp(px * uWidth, 0.00035, 0.0032);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`,
        fragmentShader: `
uniform vec3 uColor;
void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
}
`,
    });
    if (hasMorphTargets) (mat as any).morphTargets = true;
    return mat;
}
