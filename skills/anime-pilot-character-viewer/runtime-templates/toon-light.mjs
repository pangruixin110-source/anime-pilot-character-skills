import { Vector3 } from "three";

// Adapter for the supplied Anime Pilot toon shader. Other shaders can use onActor directly.
export function bindToonLight(actor) {
  const changes = [],
    clones = new Map(),
    light = new Vector3(1, 1, 1);
  function bind(src) {
    const marker = "gl_FragColor = vec4(c, 1.0);";
    if (
      !src?.uniforms?.uKey ||
      !src.uniforms.uIsFace ||
      !src.uniforms.uIsPupil ||
      !src.fragmentShader?.includes(marker)
    )
      return src;
    if (clones.has(src)) return clones.get(src);
    const m = src.clone();
    m.uniforms = {
      ...src.uniforms,
      uKey: { value: src.uniforms.uKey.value.clone() },
      houseLight: { value: light },
    };
    m.fragmentShader =
      "uniform vec3 houseLight;\n" +
      src.fragmentShader.replace(
        marker,
        "gl_FragColor = vec4(c*mix(houseLight,vec3(1.),.14*uIsFace+.12*uIsPupil),1.);",
      );
    clones.set(src, m);
    return m;
  }
  actor.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const src = mesh.material;
    changes.push([mesh, src]);
    mesh.material = Array.isArray(src) ? src.map(bind) : bind(src);
  });
  function update({ ray, bounce, weights, dim = 0 }) {
    const { x, y, z } = weights;
    light
      .set(1, 0.96, 0.86)
      .multiplyScalar(x)
      .addScaledVector(new Vector3(1, 0.62, 0.41), y)
      .addScaledVector(new Vector3(0.51, 0.64, 1), z)
      .multiplyScalar((x * 0.89 + y * 0.69 + z * 0.41) * (1 - 0.66 * dim))
      .addScaledVector(bounce, x * 0.86 + y * 0.85 + z * 0.75);
    for (const m of clones.values()) m.uniforms.uKey.value.copy(ray);
  }
  return {
    update,
    count: clones.size,
    dispose() {
      for (const [mesh, src] of changes) mesh.material = src;
      for (const m of clones.values()) m.dispose();
    },
  };
}
