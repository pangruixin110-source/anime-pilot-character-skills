// V42 quilt grid. The supplied frame is the foot-edge center; +Z points toward the head.
// support(x,z) returns a local-space surface height (bed and optionally body).
import { PlaneGeometry, Mesh, DoubleSide, MeshStandardMaterial } from "three";
export function createQuilt(
  frame,
  { width, length, support, n = 40, margin = 0.012, material },
) {
  if (
    !(width > 0 && length > 0) ||
    !Number.isInteger(n) ||
    n < 2 ||
    typeof support !== "function"
  )
    throw Error("Invalid grid");
  const geometry = new PlaneGeometry(width, length, n, n);
  const mesh = new Mesh(
    geometry,
    material ?? new MeshStandardMaterial({ side: DoubleSide }),
  );
  frame.add(mesh);
  mesh.visible = false;
  const attr = geometry.attributes.position,
    Q = attr.array,
    last = Q.slice(),
    stride = n + 1,
    edges = [],
    dx = width / n;
  for (let y = 0; y <= n; y++)
    for (let x = 0; x <= n; x++) {
      for (const [u, v, k] of [
        [1, 0, 0.86],
        [0, 1, 0.86],
        [1, 1, 0.36],
        [-1, 1, 0.36],
        [2, 0, 0.12],
        [0, 2, 0.12],
      ]) {
        if (x + u < 0 || x + u > n || y + v > n) continue;
        const a = 3 * (x + stride * y);
        edges.push([a, a + 3 * (u + stride * v), u * u, v * v, k]);
      }
    }
  let old = 0;
  return {
    mesh,
    step(cover) {
      if (!(cover >= 0 && cover <= 1)) throw Error("Cover outside [0,1]");
      mesh.visible = cover > 0;
      if (!cover) {
        old = 0;
        return;
      }
      const span = length * (0.13 + 0.87 * cover),
        dz = span / n;
      for (let i = 0; i < attr.count; i++) {
        const a = 3 * i;
        if (!old) {
          Q[a] = dx * ((i % stride) - n / 2);
          Q[a + 2] = dz * Math.floor(i / stride);
          Q[a + 1] = support(Q[a], Q[a + 2]) + margin;
          last.set(Q.subarray(a, a + 3), a);
        } else {
          Q[a + 2] *= span / old;
          last[a + 2] *= span / old;
          for (let j = a; j < a + 3; j++) {
            const p = Q[j];
            Q[j] += 0.947 * (p - last[j]) - (j === a + 1 ? 9.81 / 3600 : 0);
            last[j] = p;
          }
        }
      }
      old = span;
      for (let pass = 0; pass < 5; pass++) {
        for (const [a, b, u, v, k] of edges) {
          const x = Q[b] - Q[a],
            y = Q[b + 1] - Q[a + 1],
            z = Q[b + 2] - Q[a + 2];
          const d =
            0.5 *
            k *
            (1 -
              Math.sqrt(
                (1.035 * (u * dx * dx + v * dz * dz)) /
                  (x * x + y * y + z * z + 1e-10),
              ));
          Q[a] += x * d;
          Q[a + 1] += y * d;
          Q[a + 2] += z * d;
          Q[b] -= x * d;
          Q[b + 1] -= y * d;
          Q[b + 2] -= z * d;
        }
        for (let i = 0; i < attr.count; i++) {
          const a = 3 * i,
            j = Math.floor(i / stride),
            k = i % stride;
          if (j === 0 || j === n) Q[a + 2] = j === 0 ? 0 : span;
          if (k === 0 || k === n) Q[a] += (dx * (k - n / 2) - Q[a]) * 0.065;
          const floor = support(Q[a], Q[a + 2]) + margin;
          if (!Number.isFinite(floor)) throw Error("Missing quilt support");
          if (Q[a + 1] < floor) {
            Q[a + 1] = floor;
            for (const b of [a, a + 2]) last[b] += 0.3 * (Q[b] - last[b]);
          }
        }
      }
      attr.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
    dispose() {
      frame.remove(mesh);
      geometry.dispose();
      if (!material) mesh.material.dispose();
    },
  };
}
