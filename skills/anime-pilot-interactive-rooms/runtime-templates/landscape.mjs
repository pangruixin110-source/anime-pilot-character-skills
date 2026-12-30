import * as T from "three";
export function woodland({
  heightAt: base,
  atlas: map,
  phase,
  center,
  radius,
  seed = 721,
  clusters = 92,
  scale = 1,
  accept = () => true,
  sunDirection = { value: new T.Vector3(1, 0.6, 0.3) },
}) {
  if (
    !(scale > 0) ||
    !(radius[1] > radius[0]) ||
    !Number.isInteger(clusters) ||
    clusters < 1
  )
    throw Error("Invalid grove bounds");

  const rnd = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const verts = [],
    uv = [],
    colors = [],
    indices = [];
  for (let i = 0; i < clusters; i++) {
    const a = ((i + rnd()) * 2 * Math.PI) / clusters,
      r = radius[0] + rnd() * (radius[1] - radius[0]);
    for (let j = 0; j < 3 + Math.floor(rnd() * 4); j++) {
      const t = a + (rnd() - 0.5) * 0.133,
        d = r + (rnd() - 0.5) * 7 * scale;
      const x = center[0] + Math.cos(t) * d,
        z = center[1] + Math.sin(t) * d,
        y = base(x, z);
      if (!Number.isFinite(y) || !accept(x, y, z)) continue;
      const slot = Math.floor(rnd() * 4),
        h =
          scale *
          ((slot > 1 ? 4.5 : 3.3) +
            rnd() * 5.6 +
            ((d - radius[0]) / scale) * 0.12),
        w = h * (0.85 + rnd() * 0.45);
      const shade = 0.64 + rnd() * 0.71,
        rot = t + (rnd() - 0.5) * 0.47;
      for (let k = 0; k < 2; k++) {
        const n = verts.length / 3,
          b = rot + k * 1.5708;
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          verts.push(
            x + (u - 0.5) * w * Math.sin(b),
            y - 0.19 * scale + h * (v - 0.04),
            z - (u - 0.5) * w * Math.cos(b),
          );
          uv.push((slot + 0.006 + u * 0.988) / 4, v);
          colors.push(
            shade * (slot > 1 ? 0.72 : 1),
            shade,
            shade * (slot > 1 ? 1.1 : 0.75),
          );
        }
        indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, data, n] of [
    ["position", verts, 3],
    ["uv", uv, 2],
    ["tint", colors, 3],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, n));
  g.setIndex(indices);
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      atlas: { value: map },
      phase,
      sunDirection,
      unit: { value: scale },
    },
    vertexShader: `
 attribute vec3 tint;varying vec2 st;varying vec3 tone;varying vec3 delta;
 void main(){st=uv;tone=tint;vec4 pos=modelMatrix*vec4(position,1.);delta=pos.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*pos;}`,
    fragmentShader: `uniform sampler2D atlas;uniform vec3 sunDirection;uniform float phase;uniform float unit;varying vec2 st;varying vec3 tone;varying vec3 delta;
 void main(){
 vec4 tex=texture2D(atlas,st);if(tex.a<.34)discard;
 float d=min(phase,1.),n=max(phase-1.,0.);
 vec3 sky=mix(mix(vec3(.21,.29,.33),vec3(.30,.17,.092),d),vec3(.024,.046,.087),n);
 vec3 light=mix(mix(vec3(1.18,1.24,1.25),vec3(1.06,.64,.38),d),vec3(.09,.16,.36),n);
 vec3 sun=normalize(sunDirection);
 float path=max(0.,length(delta)/unit-13.);
 float haze=1.-exp(-path*.0017);
 float glow=pow(max(dot(normalize(delta),sun),0.),8.)*(1.-n);
 vec3 c=tex.rgb*tone*light*(.39+st.y*.92);
 gl_FragColor=vec4(mix(c,sky+vec3(.17,.11,.06)*glow,haze),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const grove = new T.Mesh(g, m);
  grove.name = "Woodland72";
  grove.raycast = () => {};
  grove.userData.count = verts.length / 24;
  return grove;
}

// Operate on a detached geometry in world space, then convert to local coordinates.
export function terrain(
  mesh,
  { height = (x, y, z) => y, tile = 3.45, tint } = {},
) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  const p = g.attributes.position,
    uv = [],
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = height(x, p.getY(i), z);
    if (!Number.isFinite(y)) throw Error("Invalid terrain height");
    p.setY(i, y);
    uv.push(x / tile, z / tile);
    if (tint) colors.push(...tint(x, y, z));
  }
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  if (tint) g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.applyMatrix4(mesh.matrixWorld.clone().invert());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function groundSampler(mesh) {
  const ray = new T.Raycaster(),
    down = new T.Vector3(0, -1, 0);
  mesh.updateWorldMatrix(true, false);
  const top = new T.Box3().setFromObject(mesh).max.y + 1;
  return (x, z) => {
    ray.set(new T.Vector3(x, top, z), down);
    return ray.intersectObject(mesh, false)[0]?.point.y;
  };
}

export function grass({
  bounds: [x0, z0, x1, z1],
  heightAt,
  count = 20000,
  seed = 67,
  scale = 1,
  accept = () => true,
}) {
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pos = [],
    color = [],
    idx = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + rand() * (x1 - x0),
      z = z0 + rand() * (z1 - z0);
    const patch =
      0.6 +
      0.13 * Math.sin(x * 3.6 + z) +
      0.17 * Math.cos(z * 5.1 + x * 2.4) +
      0.1 * Math.sin(z * 19 - x * 12);
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z) / scale;
    const f = T.MathUtils.smoothstep(
      edge + 0.075 * Math.cos(5 * x + 7 * z) + 0.055 * Math.sin(x * 17 - z * 9),
      0,
      0.47,
    );
    if (rand() > (patch + 0.14) * f) continue;
    const y = heightAt(x, z);
    if (!Number.isFinite(y) || !accept(x, y, z)) continue;
    const h = (0.019 + rand() * 0.052 * patch) * (0.16 + 0.84 * f),
      shade = 0.5 + rand() * 0.4;
    for (let j = 0; j < 3; j++) {
      const a = rand() * Math.PI * 2,
        r = 0.004 + rand() * 0.012,
        dx = Math.cos(a),
        dz = Math.sin(a),
        s = pos.length / 3;
      for (let l = 0; l < 3; l++) {
        const t = l / 2,
          w = 0.0031 * (1 - t) + 0.00018,
          bend = r + t * t * h * (0.36 + 0.21 * Math.sin(x * 4.2 + z));
        for (const sign of [-1, 1]) {
          pos.push(
            x + scale * (dx * bend + sign * w * dz),
            y + scale * (h * t - 0.003),
            z + scale * (dz * bend - sign * w * dx),
          );
          const v = shade * (0.44 + t * 0.63);
          color.push(v * (0.42 + 0.17 * patch), v * 0.72, v * 0.19);
        }
      }
      idx.push(
        s,
        s + 1,
        s + 2,
        s + 1,
        s + 3,
        s + 2,
        s + 2,
        s + 3,
        s + 4,
        s + 3,
        s + 5,
        s + 4,
      );
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.96,
    }),
  );
  m.receiveShadow = true;
  m.userData.skipReflection = true;
  return m;
}

// Supply a Y-up prototype and poses [x,z,height,yaw,widthFactor].
export function instances(root, poses, heightAt, batch = 8) {
  if (!Number.isInteger(batch) || batch < 1) throw Error("Invalid batch");
  const copy = root.clone(true),
    group = new T.Group();
  copy.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(copy),
    height = box.max.y - box.min.y;
  if (!(height > 0)) throw Error("Empty prototype");
  const center = box.getCenter(new T.Vector3());
  const mats = [];
  for (const [x, z, h, yaw = 0, spread = 1] of poses) {
    const y = heightAt(x, z);
    if (!Number.isFinite(y)) continue;
    const q = new T.Object3D();
    q.position.set(x, y, z);
    q.rotation.y = yaw;
    q.scale.set(spread, 1, spread).multiplyScalar(h / height);
    q.updateMatrix();
    mats.push(
      q.matrix.multiply(
        new T.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z),
      ),
    );
  }
  copy.traverseVisible((m) => {
    if (!m.isMesh) return;
    if (m.isSkinnedMesh || m.isInstancedMesh)
      throw Error("Expected static prototype");
    for (let start = 0; start < mats.length; start += batch) {
      const list = mats.slice(start, start + batch),
        obj = new T.InstancedMesh(m.geometry, m.material, list.length);
      obj.userData = { ...m.userData };
      obj.receiveShadow = true;
      list.forEach((matrix, i) => {
        obj.setMatrixAt(i, matrix.clone().multiply(m.matrixWorld));
        obj.setColorAt(
          i,
          new T.Color().setHSL(
            0.21 + 0.04 * Math.sin(start + i),
            0.18,
            0.84 + 0.09 * Math.cos(start + i),
          ),
        );
      });
      group.add(obj);
    }
  });
  return group;
}
