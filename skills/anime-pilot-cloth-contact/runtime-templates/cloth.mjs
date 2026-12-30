import {
  Vector3,
  Line3,
  Matrix3,
  Matrix4,
  BufferAttribute,
  DynamicDrawUsage,
  MeshDepthMaterial,
  MeshDistanceMaterial,
  RGBADepthPacking,
  Raycaster,
} from "three";
const V = () => new Vector3();
const world = (o) => (o.isVector3 ? o.clone() : o.getWorldPosition(V()));
export function capsule(a, b, radius) {
  const line = new Line3(),
    q = V();
  if (!(radius > 0)) throw Error("Invalid capsule");
  return {
    update() {
      line.set(world(a), world(b));
    },
    project(p, margin) {
      if (line.distanceSq() < 1e-16) q.copy(line.start);
      else line.closestPointToPoint(p, true, q);
      const d = q.distanceTo(p),
        depth = radius + margin - d;
      if (depth <= 0) return 0;
      if (d < 1e-9) p.copy(q).add(V().set(radius + margin, 0, 0));
      else p.addScaledVector(q.sub(p), -depth / d);
      return depth;
    },
  };
}

// Sample a local XZ height field from actual furniture meshes. Rebuild for a changed shape.
export function surface(frame, { width, length, height = () => 0, edge = 0 }) {
  if (!(width > 0 && length > 0)) throw Error("Invalid surface dimensions");
  const inv = new Matrix4(),
    mat = new Matrix4(),
    q = V();
  const api = {
    update() {
      frame.updateWorldMatrix(true, false);
      mat.copy(frame.matrixWorld);
      inv.copy(mat).invert();
    },
    gap(p) {
      q.copy(p).applyMatrix4(inv);
      if (Math.abs(q.x) > width / 2 || Math.abs(q.z) > length / 2)
        return Infinity;
      return q.y - height(q.x, q.z);
    },
    project(p, margin) {
      const gap = api.gap(p);
      if (gap >= margin) return 0;
      const depth = margin - gap;
      // Move a low hem to the nearer edge instead of dragging it through the tabletop.
      const dx = width / 2 - Math.abs(q.x),
        dz = length / 2 - Math.abs(q.z);
      if (edge > 0 && Math.min(dx, dz) < Math.min(edge, depth)) {
        if (dx < dz) q.x = (Math.sign(q.x) || 1) * (width / 2 + margin);
        else q.z = (Math.sign(q.z) || 1) * (length / 2 + margin);
      } else q.y += depth;
      p.copy(q).applyMatrix4(mat);
      return depth;
    },
  };
  api.update();
  return api;
}
export function sampleHeight(
  frame,
  meshes,
  { width, length, n = 32, above = 2 },
) {
  if (!Number.isInteger(n) || n < 1 || !meshes.length)
    throw Error("Invalid height grid");
  frame.updateWorldMatrix(true, true);
  for (const m of meshes) m.updateWorldMatrix(true, true);
  const ray = new Raycaster(),
    grid = [],
    step = n + 1;
  ray.ray.direction.set(0, -1, 0).transformDirection(frame.matrixWorld);
  for (let z = 0; z <= n; z++)
    for (let x = 0; x <= n; x++) {
      ray.ray.origin
        .set(width * (x / n - 0.5), above, length * (z / n - 0.5))
        .applyMatrix4(frame.matrixWorld);
      const hit = ray.intersectObjects(meshes, true)[0];
      if (!hit) throw Error("No support at grid point " + x + "," + z);
      grid.push(frame.worldToLocal(hit.point).y);
    }
  return (x, z) => {
    const u = Math.min(n - 1e-8, Math.max(0, (x / width + 0.5) * n)),
      v = Math.min(n - 1e-8, Math.max(0, (z / length + 0.5) * n));
    const i = Math.floor(u),
      j = Math.floor(v),
      k = i + j * step;
    const row = (t) => grid[t] + (u - i) * (grid[t + 1] - grid[t]);
    return row(k) + (v - j) * (row(k + step) - row(k));
  };
}

// XPBD edges in world units. A mass of zero is a hard attachment.
export function cloth({
  points,
  triangles,
  weights,
  compliance = 0.00002,
  damping = 0.947,
  gravity = V().set(0, -9.81, 0),
  iterations = 5,
  margin = 0.004,
}) {
  if (
    !points.length ||
    triangles.length % 3 ||
    !(iterations >= 1) ||
    !Number.isInteger(iterations) ||
    compliance < 0
  )
    throw Error("Invalid cloth");
  const x = points.map((p) => p.clone()),
    prev = x.map((p) => p.clone()),
    edges = [],
    seen = new Set();
  const w = x.map((_, i) => weights?.[i] ?? 1);
  if (w.some((v) => !Number.isFinite(v) || v < 0))
    throw Error("Invalid inverse mass");
  for (let k = 0; k < triangles.length; k += 3)
    for (let j = 0; j < 3; j++) {
      const a = triangles[k + j],
        b = triangles[k + ((j + 1) % 3)];
      if (!x[a] || !x[b]) throw Error("Bad triangle index");
      const key = Math.min(a, b) * x.length + Math.max(a, b);
      if (a === b || seen.has(key)) continue;
      seen.add(key);
      edges.push({ a, b, rest: x[a].distanceTo(x[b]), lambda: 0 });
    }
  const tmp = V();
  return {
    points: x,
    reset(targets = points) {
      x.forEach((p, i) => {
        p.copy(targets[i]);
        prev[i].copy(p);
      });
    },
    step(
      dt,
      {
        targets = points,
        colliders = [],
        follow = 0,
        maxOffset = Infinity,
      } = {},
    ) {
      if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1)
        throw Error("Use a positive fixed step <= 0.1 s");
      const alpha = compliance / (dt * dt);
      for (const c of colliders) c.update?.();
      let contacts = 0,
        peak = 0,
        stretch = 0;
      for (let i = 0; i < x.length; i++) {
        const p = x[i];
        if (!w[i]) {
          p.copy(targets[i]);
          prev[i].copy(p);
          continue;
        }
        tmp.subVectors(p, prev[i]).multiplyScalar(damping);
        prev[i].copy(p);
        p.add(tmp)
          .addScaledVector(gravity, dt * dt)
          .lerp(targets[i], follow);
      }
      for (const e of edges) e.lambda = 0;
      for (let pass = 0; pass < iterations; pass++) {
        for (const e of edges) {
          const { a, b, rest } = e,
            d = tmp.subVectors(x[a], x[b]).length();
          if (d < 1e-9 || !(w[a] + w[b] > 0)) continue;
          const dl = (rest - d - alpha * e.lambda) / (w[a] + w[b] + alpha);
          e.lambda += dl;
          x[a].addScaledVector(tmp, (dl * w[a]) / d);
          x[b].addScaledVector(tmp, (-dl * w[b]) / d);
        }
        for (let i = 0; i < x.length; i++)
          if (w[i]) {
            const p = x[i];
            if (Number.isFinite(maxOffset))
              p.copy(
                tmp.subVectors(p, targets[i]).clampLength(0, maxOffset),
              ).add(targets[i]);
            for (const c of colliders) {
              const d = c.project(p, margin, prev[i]);
              if (d > 0) {
                contacts++;
                peak = Math.max(peak, d);
              }
            }
          }
      }
      for (const { a, b, rest } of edges)
        if (rest > 1e-7)
          stretch = Math.max(stretch, x[a].distanceTo(x[b]) / rest - 1);
      if (!x.every((p) => Number.isFinite(p.lengthSq())))
        throw Error("Unstable cloth");
      return { contacts, peak, stretch };
    },
  };
}

// Material hook for standard Three.js WebGL passes. Operate on cloned resources only.
export function bindCloth(mesh, { pin = () => false, ...options } = {}) {
  const original = {
    geometry: mesh.geometry,
    material: mesh.material,
    customDepthMaterial: mesh.customDepthMaterial,
    customDistanceMaterial: mesh.customDistanceMaterial,
    frustumCulled: mesh.frustumCulled,
  };
  const raw = mesh.getVertexPosition.bind(mesh),
    own = Object.hasOwn(mesh, "getVertexPosition"),
    method = mesh.getVertexPosition;
  const geo = mesh.geometry.clone(),
    count = geo.attributes.position.count;
  if (geo.hasAttribute("pilotDelta")) throw Error("Cloth already bound");
  const attr = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  geo.setAttribute("pilotDelta", attr);
  const targets = Array.from({ length: count }, V),
    tmp = V(),
    inverse = new Matrix3();
  function sample() {
    mesh.updateWorldMatrix(true, false);
    mesh.updateMatrixWorld(true);
    targets.forEach((p, i) => raw(i, p).applyMatrix4(mesh.matrixWorld));
  }
  sample();
  const solver = cloth({
    ...options,
    points: targets,
    triangles: geo.index?.array ?? targets.map((_, i) => i),
    weights: targets.map((p, i) => (pin(i, p.clone()) ? 0 : 1)),
  });
  const materials = [];
  function patch(m) {
    const prior = m.onBeforeCompile,
      cache = m.customProgramCacheKey();
    m.customProgramCacheKey = () => cache + "-pilot-delta";
    m.onBeforeCompile = function (shader, renderer) {
      prior.call(this, shader, renderer);
      const key = "#include <skinning_vertex>";
      if (!shader.vertexShader.includes(key))
        throw Error("Shader needs skinning_vertex hook");
      shader.vertexShader =
        "attribute vec3 pilotDelta;\n" +
        shader.vertexShader.replace(key, key + "\ntransformed += pilotDelta;");
    };
    materials.push(m);
    return m;
  }
  const clone = (m) => {
    const copy = m.clone();
    copy.onBeforeCompile = m.onBeforeCompile;
    copy.customProgramCacheKey = m.customProgramCacheKey;
    return patch(copy);
  };
  mesh.material = Array.isArray(mesh.material)
    ? mesh.material.map(clone)
    : clone(mesh.material);
  mesh.customDepthMaterial = original.customDepthMaterial
    ? clone(original.customDepthMaterial)
    : patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
  mesh.customDistanceMaterial = original.customDistanceMaterial
    ? clone(original.customDistanceMaterial)
    : patch(new MeshDistanceMaterial());
  mesh.geometry = geo;
  mesh.frustumCulled = false;
  mesh.getVertexPosition = (i, out) =>
    raw(i, out).add(tmp.fromBufferAttribute(attr, i));
  return {
    points: solver.points,
    reset() {
      sample();
      solver.reset(targets);
      attr.array.fill(0);
      attr.needsUpdate = true;
    },
    step(dt, params = {}) {
      sample();
      const stats = solver.step(dt, { follow: 0.4, ...params, targets });
      inverse.setFromMatrix4(mesh.matrixWorld).invert();
      solver.points.forEach((p, i) =>
        tmp
          .subVectors(p, targets[i])
          .applyMatrix3(inverse)
          .toArray(attr.array, 3 * i),
      );
      attr.needsUpdate = true;
      return stats;
    },
    dispose() {
      Object.assign(mesh, original);
      if (own) mesh.getVertexPosition = method;
      else delete mesh.getVertexPosition;
      geo.dispose();
      materials.forEach((m) => m.dispose());
    },
  };
}

// Spatial hash for point proxies on a second garment. Solve the inner layer first.
export function particleLayer(points, radius) {
  if (!(radius > 0)) throw Error("Invalid radius");
  const bins = new Map(),
    key = (x, y, z) => x + "," + y + "," + z,
    tmp = V();
  return {
    update() {
      bins.clear();
      for (const p of points) {
        const k = key(
          Math.floor(p.x / radius),
          Math.floor(p.y / radius),
          Math.floor(p.z / radius),
        );
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(p);
      }
    },
    project(p, margin) {
      const x = Math.floor(p.x / radius),
        y = Math.floor(p.y / radius),
        z = Math.floor(p.z / radius),
        r = Math.ceil((radius + margin) / radius);
      let peak = 0;
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++)
          for (let k = -r; k <= r; k++) {
            const list = bins.get(key(x + i, y + j, z + k));
            if (list)
              for (const q of list) {
                const d = tmp.subVectors(p, q).length(),
                  depth = radius + margin - d;
                if (depth > 0) {
                  if (d > 1e-9) p.addScaledVector(tmp, depth / d);
                  else p.y += depth;
                  peak = Math.max(peak, depth);
                }
              }
          }
      return peak;
    },
  };
}

// Segment vs expanded sphere in relative space. Returns first impact, not mesh CCD.
export function sweptSphere(from, to, oldCenter, center, radius) {
  const start = from.clone().sub(oldCenter),
    travel = to.clone().sub(center).sub(start);
  const a = travel.lengthSq(),
    b = start.dot(travel),
    c = start.lengthSq() - radius * radius;
  if (c <= 0) return 0;
  if (a < 1e-14 || b >= 0 || b * b < a * c) return null;
  const t = c / (-b + Math.sqrt(b * b - a * c));
  return t <= 1 ? t : null;
}

// One collider per moving joint. Track the previous center across fixed steps.
export function movingSphere(node, radius) {
  let last = null,
    center,
    prior;
  const normal = V();
  return {
    reset() {
      last = null;
    },
    update() {
      center = world(node);
      prior = last ?? center;
      last = center;
    },
    project(p, margin, previous) {
      const r = radius + margin;
      const t = sweptSphere(previous, p, prior, center, r);
      if (t === null) return 0;
      if (t === 0) normal.subVectors(previous, prior);
      else normal.copy(previous).lerp(p, t).sub(prior.clone().lerp(center, t));
      if (normal.lengthSq() < 1e-14) normal.set(0, 1, 0);
      normal.normalize();
      const depth = r - normal.dot(p) + normal.dot(center);
      if (depth > 0) p.addScaledVector(normal, depth);
      return Math.max(0, depth);
    },
  };
}
