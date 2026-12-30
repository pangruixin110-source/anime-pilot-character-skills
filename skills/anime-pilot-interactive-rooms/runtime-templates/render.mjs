import * as T from "three";
import { volume, lightPatch } from "./probes.mjs";
import { createReflections } from "./reflection.mjs";
import { skyDome } from "./sky.mjs";
export * from "./landscape.mjs";
export * from "./assets.mjs";

export const periods = [
  {
    sun: 0xfff4e2,
    power: 1.04,
    hemi: 0.3,
    sky: 0xd7e6ff,
    ground: 0xffd9bc,
    lamp: 0.66,
    env: 0.23,
    gi: 1.16,
    exposure: 1.28,
    direction: [6, 3.6, 1.8],
  },
  {
    sun: 0xffac69,
    power: 0.74,
    hemi: 0.22,
    sky: 0xffd9bc,
    ground: 0xb48566,
    lamp: 1.06,
    env: 0.094,
    gi: 0.98,
    exposure: 1.17,
    direction: [6, 1.6, 3.1],
  },
  {
    sun: 0x9fbfff,
    power: 0.13,
    hemi: 0.13,
    sky: 0x91acff,
    ground: 0x443f57,
    lamp: 1.34,
    env: 0.021,
    gi: 0.84,
    exposure: 1.11,
    direction: [6, 4.3, -2],
  },
];
export function weights(t) {
  if (!Number.isFinite(t) || t < 0 || t > 2)
    throw RangeError("phase must be in [0,2]");
  return new T.Vector3(
    Math.max(1 - t, 0),
    1 - Math.abs(1 - t),
    Math.max(0, t - 1),
  );
}

// Local substitution only. Shadowed point lights always use the stock chunk.
export function pointLoop(src = T.ShaderChunk.lights_fragment_begin) {
  const i = src.indexOf("i < NUM_POINT_LIGHTS");
  const a = src.lastIndexOf("#pragma unroll_loop_start", i),
    b = src.indexOf("#pragma unroll_loop_end", i);
  if (T.REVISION !== "174" || i < 0 || a < 0 || b < i) return src;
  const stock = src.slice(a, b + 23);
  if (!stock.includes("RE_Direct( directLight")) return src;
  const fast = src
    .slice(a, b)
    .replace("#pragma unroll_loop_start", "")
    .replaceAll("UNROLLED_LOOP_INDEX", "0")
    .replace(
      "RE_Direct( directLight",
      "if(!directLight.visible) continue; RE_Direct( directLight",
    );
  return (
    src.slice(0, a) +
    "\n#if NUM_POINT_LIGHT_SHADOWS > 0\n" +
    stock +
    "\n#else\n" +
    fast +
    "\n#endif\n" +
    src.slice(b + 23)
  );
}

function leafPatch(s) {
  s.fragmentShader = s.fragmentShader.replace(
    "#include <lights_fragment_end>",
    `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    vec3 L72=directionalLights[0].direction;
    vec3 eye72=normalize(vViewPosition);
    float back72=pow(max(dot(eye72,-L72),0.),4.);
    float thin72=smoothstep(-.1,.93,-dot(normal,L72))*(.12+.67*back72);
    thin72*=mix(.48,1.07,smoothstep(.025,.32,diffuseColor.g));
    thin72+=.17*pow(1.-clamp(abs(dot(normal,eye72)),0.,1.),3.)*back72;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*.018*max(0.,normal.y+.25);
    reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.14,1.,.56)*directionalLights[0].color*thin72;
    #endif`,
  );
}

export function createRender({
  renderer,
  scene,
  world,
  actor,
  environment,
  rotation = 0,
  sky = true,
  profiles = periods,
  lamps = [],
  surface = () => ({}),
  bounce,
  occlusion,
  opening,
  reflections = {},
  sunDirection = { value: new T.Vector3() },
  fastLights = true,
  onActor,
  phase = { value: 0 },
  sunPower = 1.16,
  shadow = false,
}) {
  if (
    !renderer?.isWebGLRenderer ||
    !scene?.isScene ||
    !world?.isObject3D ||
    profiles.length !== 3
  )
    throw Error("Expected WebGLRenderer, Scene, world root and three profiles");
  const saved = {
    environment: scene.environment,
    rotation: scene.environmentRotation.clone(),
    intensity: scene.environmentIntensity,
    exposure: renderer.toneMappingExposure,
    tone: renderer.toneMapping,
  };
  const gi = bounce && volume(bounce, true),
    ao = occlusion && volume(occlusion);
  const beam = opening && {
    aperture72: opening.center,
    right72: opening.right,
    up72: opening.up,
    halfSize72: opening.halfSize,
    ray72: new T.Vector3(),
    beam72: new T.Color(),
  };
  const blend = { value: weights(phase.value) },
    strength = { value: 1 };
  const sun = new T.DirectionalLight(),
    hemi = new T.HemisphereLight();
  const original = lamps.map((l) => l.intensity);
  const probe = reflections
    ? createReflections(scene, renderer, reflections)
    : null;
  const copies = [],
    owned = [],
    geo = [],
    cache = new Map();
  const dome =
    environment && sky
      ? skyDome(environment, phase, rotation, sunDirection)
      : null;
  const env = environment?.clone();
  if (
    env?.isDataTexture &&
    env.image.width > 512 &&
    env.image.data.length === env.image.width * env.image.height * 4
  ) {
    const { data, width, height } = env.image,
      out = new data.constructor(512 * 256 * 4);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 512; x++) {
        const i =
          4 *
          (Math.floor(((y + 0.5) * height) / 256) * width +
            Math.floor(((x + 0.5) * width) / 512));
        out.set(data.subarray(i, i + 4), 4 * (y * 512 + x));
      }
    env.source = new T.Source({ data: out, width: 512, height: 256 });
  }
  let stopped = false,
    reflective = false;
  function dispose() {
    if (stopped) return;
    stopped = true;
    for (const [m, a] of copies) m.material = a;
    for (const [m, g] of geo) {
      m.geometry.dispose();
      m.geometry = g;
    }
    owned.forEach((m) => m.dispose());
    lamps.forEach((l, i) => (l.intensity = original[i]));
    for (const o of [sun, hemi, sun.target, dome]) o?.removeFromParent();
    dome?.geometry.dispose();
    dome?.material.dispose();
    sun.dispose();
    hemi.dispose();
    probe?.dispose();
    gi?.dispose();
    ao?.dispose();
    env?.dispose();
    scene.environment = saved.environment;
    scene.environmentRotation.copy(saved.rotation);
    scene.environmentIntensity = saved.intensity;
    renderer.toneMappingExposure = saved.exposure;
    renderer.toneMapping = saved.tone;
  }
  function patch(m, src, index) {
    if (!src.isMeshStandardMaterial) return src;
    const opts = surface(m, src, index);
    if (opts === false) return src;
    const { pbr, reflect, leaf, window: lit } = opts ?? {};
    const key = JSON.stringify([src.uuid, reflect, !!leaf, !!lit]);
    if (!pbr && !leaf && cache.has(key)) return cache.get(key);
    const a = src.clone();
    owned.push(a);
    if (!pbr && !leaf) cache.set(key, a);
    if (pbr) a.setValues(pbr);
    if (leaf) {
      a.side = T.DoubleSide;
      if (!Array.isArray(m.material)) {
        geo.push([m, m.geometry]);
        const g = (m.geometry = m.geometry.clone()),
          p = g.attributes.position,
          colors = [];
        g.computeBoundingBox();
        for (let j = 0; j < p.count; j++) {
          const x = p.getX(j),
            y = p.getY(j),
            z = p.getZ(j);
          const c = T.MathUtils.smoothstep(
            y,
            g.boundingBox.min.y,
            g.boundingBox.max.y,
          );
          const v =
            0.55 +
            0.38 * c +
            0.22 * Math.sin(x * 4 + z * 5 + y * 3) +
            0.12 * Math.sin(y * 11 - z * 3);
          colors.push(v * (0.81 + 0.18 * c), v, v * (0.9 - 0.21 * c));
        }
        g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
        a.vertexColors = true;
      }
    }
    const prior = src.onBeforeCompile;
    const program =
      src.customProgramCacheKey() +
      JSON.stringify([reflect, !!leaf, !!lit]) +
      Boolean(gi) +
      Boolean(ao) +
      Boolean(beam) +
      fastLights;
    a.customProgramCacheKey = () => program;
    a.onBeforeCompile = (s, r) => {
      prior.call(a, s, r);
      if (leaf) leafPatch(s);
      if (gi || ao || (lit && beam))
        lightPatch(s, {
          gi,
          ao,
          weights: blend,
          strength,
          opening: lit && beam,
        });
      if (fastLights)
        s.fragmentShader = s.fragmentShader.replace(
          "#include <lights_fragment_begin>",
          pointLoop(),
        );
    };
    if (probe && reflect) {
      probe.bind(a, reflect);
      reflective = true;
    }
    return a;
  }
  try {
    renderer.toneMapping = T.ACESFilmicToneMapping;
    if (env) {
      env.mapping = T.EquirectangularReflectionMapping;
      env.needsUpdate = true;
      scene.environment = env;
      scene.environmentRotation.y = rotation;
    }
    sun.castShadow = shadow;
    scene.add(sun, sun.target, hemi);
    if (dome) scene.add(dome);
    const skip = new Set();
    actor?.traverse((o) => skip.add(o));
    world.traverse((m) => {
      if (!m.isMesh || skip.has(m)) return;
      const src = m.material;
      copies.push([m, src]);
      m.material = Array.isArray(src)
        ? src.map((a, i) => patch(m, a, i))
        : patch(m, src, 0);
    });
  } catch (e) {
    dispose();
    throw e;
  }
  let goal = phase.value;
  const focus = new T.Vector3();
  function update(camera, dt = 0, { position, dim = 0, force = false } = {}) {
    if (stopped) throw Error("Disposed renderer adapter");
    phase.value = T.MathUtils.damp(phase.value, goal, 4.3, dt);
    const w = blend.value.copy(weights(phase.value)),
      v = w.toArray();
    const mix = (k) => profiles.reduce((a, p, i) => a + p[k] * v[i], 0);
    const color = (k) =>
      profiles.reduce(
        (a, p, i) => a.add(new T.Color(p[k]).multiplyScalar(v[i])),
        new T.Color(0),
      );
    const ray = profiles.reduce(
      (a, p, i) => a.addScaledVector(new T.Vector3(...p.direction), v[i]),
      new T.Vector3(),
    );
    if (position) focus.copy(position);
    else (actor || camera).getWorldPosition(focus);
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(ray);
    sun.color.copy(color("sun"));
    sun.intensity = sunPower * mix("power") * (1 - 0.91 * dim);
    hemi.color.copy(color("sky"));
    hemi.groundColor.copy(color("ground"));
    hemi.intensity = mix("hemi") * (1 - 0.75 * dim);
    lamps.forEach(
      (l, i) => (l.intensity = original[i] * mix("lamp") * (1 - 0.9 * dim)),
    );
    renderer.toneMappingExposure = mix("exposure") * (1 - 0.14 * dim);
    scene.environmentIntensity = mix("env") * (1 - 0.85 * dim);
    strength.value = 1.2 * mix("gi") * (1 - 0.85 * dim);
    ray.normalize();
    sunDirection.value.copy(ray);
    if (beam) {
      beam.ray72.copy(ray);
      beam.beam72.copy(sun.color).multiplyScalar(sun.intensity * 0.7);
    }
    onActor?.({
      actor,
      ray,
      color: sun.color.clone(),
      bounce: gi?.sample(focus, w) ?? new T.Vector3(),
      weights: w.clone(),
      dim,
    });
    if (reflective)
      probe.update(camera, force, Math.abs(goal - phase.value) > 0.001);
  }
  async function warmup(camera) {
    const prior = renderer.debug.onShaderError,
      enabled = renderer.debug.checkShaderErrors;
    let failure;
    renderer.debug.checkShaderErrors = true;
    renderer.debug.onShaderError = (gl, p, vs, fs) => {
      failure = new Error(
        [
          gl.getProgramInfoLog(p),
          gl.getShaderInfoLog(vs),
          gl.getShaderInfoLog(fs),
        ].join("\n"),
      );
      prior?.(gl, p, vs, fs);
    };
    try {
      await renderer.compileAsync(scene, camera);
      update(camera, 0, { force: true });
      renderer.render(scene, camera);
      if (failure) throw failure;
    } finally {
      renderer.debug.onShaderError = prior;
      renderer.debug.checkShaderErrors = enabled;
    }
    const gl = renderer.getContext(),
      error = gl.getError();
    if (error !== gl.NO_ERROR) throw Error("WebGL error " + error);
  }
  return {
    update,
    warmup,
    dispose,
    sun,
    hemi,
    phase,
    stats: probe?.stats,
    setPhase(t, instant = false) {
      weights(t);
      goal = t;
      if (instant) phase.value = t;
    },
  };
}

// Select the nearest authored fixtures without changing shader light counts every frame.
export function lightPool(
  scene,
  points,
  { count = 4, color = 0xffead3, power = 1.6, distance = 4.5 } = {},
) {
  const fixtures = points.map((p) =>
    p.isVector3 ? p.clone() : new T.Vector3(...p),
  );
  const lamps = Array.from(
    { length: Math.min(count, fixtures.length) },
    () => new T.PointLight(color, power, distance),
  );
  lamps.forEach((l) => scene.add(l));
  function update(target) {
    fixtures.sort(
      (a, b) => a.distanceToSquared(target) - b.distanceToSquared(target),
    );
    lamps.forEach((l, i) => l.position.copy(fixtures[i]));
  }
  update(new T.Vector3());
  return {
    lamps,
    update,
    dispose() {
      lamps.forEach((l) => {
        l.removeFromParent();
        l.dispose();
      });
    },
  };
}
