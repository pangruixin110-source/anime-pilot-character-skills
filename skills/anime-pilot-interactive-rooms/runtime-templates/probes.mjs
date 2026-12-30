import * as T from "three";

// Data layout: X fastest, then Z, Y. Three consecutive RGB volumes for GI.
export function volume({ size, min, extent, bytes }, gi = false) {
  const [x, z, y] = size;
  if (
    [size, min, extent].some((v) => v.length !== 3) ||
    !size.every((v) => Number.isSafeInteger(v) && v > 0) ||
    !min.every(Number.isFinite) ||
    !extent.every((v) => Number.isFinite(v) && v > 0) ||
    !(bytes instanceof Uint8Array) ||
    bytes.length !== x * z * y * (gi ? 9 : 1)
  )
    throw new Error("Invalid probe dimensions, bounds or byte count");
  const pixels = gi ? new Uint8Array((bytes.length / 3) * 4) : bytes;
  if (gi)
    for (let i = 0, j = 0; i < bytes.length; i += 3, j += 4) {
      pixels[j] = bytes[i];
      pixels[j + 1] = bytes[i + 1];
      pixels[j + 2] = bytes[i + 2];
      pixels[j + 3] = 255;
    }
  const tex = new T.Data3DTexture(pixels, x, z, y * (gi ? 3 : 1));
  tex.format = gi ? T.RGBAFormat : T.RedFormat;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  const lo = new T.Vector3(...min),
    span = new T.Vector3(...extent);
  function sample(p, weights) {
    const q = p.clone().sub(lo).divide(span);
    const axes = [q.x, q.z, q.y].map((a, i) =>
      T.MathUtils.clamp(a * size[i] - 0.5, 0, size[i] - 1),
    );
    const out = new T.Vector3();
    if (!gi || q.toArray().some((v) => v < 0 || v > 1)) return out;
    for (let i = 0; i < 8; i++) {
      let w = 1,
        j = 0;
      axes.forEach((v, k) => {
        const n = Math.floor(v),
          b = (i >> k) & 1;
        w *= b ? v - n : 1 - v + n;
        j += Math.min(n + b, size[k] - 1) * [1, x, x * z][k];
      });
      for (let c = 0; c < 3; c++)
        for (let t = 0; t < 3; t++)
          out.setComponent(
            c,
            out.getComponent(c) +
              w *
                weights.getComponent(t) *
                (bytes[3 * (j + t * x * z * y) + c] / 192) ** 2,
          );
    }
    return out;
  }
  return { tex, lo, span, sample, dispose: () => tex.dispose() };
}

export function lightPatch(shader, { gi, ao, weights, strength, opening }) {
  const defs = ["uniform vec3 pilotWeights; uniform float pilotGI;"];
  Object.assign(shader.uniforms, { pilotWeights: weights, pilotGI: strength });
  let code = `
    vec3 wp72=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
    vec3 wn72=inverseTransformDirection(normal,viewMatrix);
  `;
  for (const [name, v] of [
    ["bounce", gi],
    ["block", ao],
  ])
    if (v) {
      defs.push(
        `uniform highp sampler3D ${name}72; uniform vec3 ${name}Min72, ${name}Span72;`,
      );
      shader.uniforms[name + "72"] = { value: v.tex };
      shader.uniforms[name + "Min72"] = { value: v.lo };
      shader.uniforms[name + "Span72"] = { value: v.span };
    }
  if (gi)
    code += `
    vec3 g72=((wp72+.135*wn72-bounceMin72)/bounceSpan72).xzy;
    if(all(greaterThanEqual(g72,vec3(0.)))&&all(lessThanEqual(g72,vec3(1.)))){
      vec3 half72=.5*vec3(1.,1.,3.)/vec3(textureSize(bounce72,0));
      g72=clamp(g72,half72,1.-half72);
      vec3 sum72=vec3(0.);
      for(int k=0;k<3;k++)if(pilotWeights[k]>.0001){
        vec3 light72=textureLod(bounce72,vec3(g72.xy,(g72.z+float(k))/3.),0.).rgb*1.328125;
        sum72+=light72*light72*pilotWeights[k];
      }
      reflectedLight.indirectDiffuse+=min(sum72,vec3(.55))*material.diffuseColor*pilotGI;
    }`;
  if (ao)
    code += `
    vec3 a72=((wp72+.096*wn72-blockMin72)/blockSpan72).xzy;
    if(all(greaterThanEqual(a72,vec3(0.)))&&all(lessThanEqual(a72,vec3(1.)))){
      float att72=1.-.68*smoothstep(.12,.53,texture(block72,a72).r);
      reflectedLight.indirectDiffuse*=att72;
      reflectedLight.directDiffuse*=mix(1.,att72,.63);
    }`;
  if (opening) {
    defs.push(
      "uniform vec3 aperture72,right72,up72,ray72,beam72; uniform vec2 halfSize72;",
    );
    for (const [k, v] of Object.entries(opening))
      shader.uniforms[k + "72"] = { value: v };
    code += `
      vec3 n72=cross(right72,up72);
      float d72=dot(ray72,n72);
      float t72=dot(aperture72-wp72,n72)/(abs(d72)>.001?d72:1.);
      if(abs(d72)>.001&&t72>0.){
        vec3 h72=wp72+t72*ray72-aperture72;
        vec2 uv72=abs(vec2(dot(h72,right72),dot(h72,up72)))/halfSize72;
        float hit72=1.-smoothstep(.86,1.06,max(uv72.x,uv72.y));
        reflectedLight.directDiffuse+=material.diffuseColor*beam72*hit72*max(0.,dot(wn72,ray72))*pilotGI;
      }`;
  }
  shader.fragmentShader =
    defs.join("\n") +
    "\n" +
    shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      "#include <lights_fragment_end>\n" + code,
    );
}
