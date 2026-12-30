import {
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  Matrix4,
} from "three";
import { MeshBVH } from "three-mesh-bvh";

// Refit a private world-space copy, including skinning, morphs and pilotDelta.
export function createAudit(meshes, pairs) {
  const entries = new Map(),
    p = new Vector3(),
    identity = new Matrix4();
  for (const [key, m] of Object.entries(meshes)) {
    if (!m?.isMesh) throw Error("Expected mesh " + key);
    const g = new BufferGeometry(),
      count = m.geometry.attributes.position.count;
    g.setAttribute(
      "position",
      new Float32BufferAttribute(new Float32Array(count * 3), 3),
    );
    if (m.geometry.index) g.setIndex(m.geometry.index.clone());
    entries.set(key, { m, g });
  }
  for (const [a, b] of pairs)
    if (a === b || !entries.has(a) || !entries.has(b))
      throw Error("Invalid pair " + a + " / " + b);
  return {
    measure(support, tolerance = 0.003) {
      const surfaces = {},
        crossings = [];
      support?.update?.();
      for (const [key, e] of entries) {
        const attr = e.g.attributes.position;
        let sampled = 0,
          penetrating = 0,
          peak = 0;
        e.m.updateWorldMatrix(true, false);
        e.m.updateMatrixWorld(true);
        for (let i = 0; i < attr.count; i++) {
          e.m.getVertexPosition(i, p).applyMatrix4(e.m.matrixWorld);
          attr.setXYZ(i, p.x, p.y, p.z);
          if (support) {
            const gap = support.gap(p);
            if (Number.isFinite(gap)) {
              sampled++;
              if (gap < -tolerance) penetrating++;
              peak = Math.max(peak, -gap);
            }
          }
        }
        if (support)
          surfaces[key] = { sampled, penetrating, peak: sampled ? peak : null };
        if (!e.tree) e.tree = new MeshBVH(e.g, { indirect: true });
        else e.tree.refit();
      }
      for (const [a, b] of pairs) {
        let count = 0;
        entries.get(a).tree.bvhcast(entries.get(b).tree, identity, {
          intersectsTriangles(t, u) {
            if (t.intersectsTriangle(u)) count++;
            return false;
          },
        });
        crossings.push({ a, b, count });
      }
      return { surfaces, crossings };
    },
    dispose() {
      for (const e of entries.values()) e.g.dispose();
      entries.clear();
    },
  };
}

// Build camera transforms without touching the user's active camera.
export function orbitViews(
  camera,
  center,
  { radius, count = 12, pitch = 0.18, yaw = 0 },
) {
  if (!Number.isInteger(count) || count < 1 || !(radius > 0))
    throw Error("Invalid orbit");
  return Array.from({ length: count }, (_, i) => {
    const view = camera.clone(false),
      a = yaw + (i * 2 * Math.PI) / count;
    view.position
      .set(
        Math.sin(a) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(a) * Math.cos(pitch),
      )
      .multiplyScalar(radius)
      .add(center);
    view.lookAt(center);
    view.updateMatrixWorld(true);
    return view;
  });
}
