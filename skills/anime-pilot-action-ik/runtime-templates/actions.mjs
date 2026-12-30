import { Vector3, Quaternion, MathUtils, Line3 } from "three";

const { clamp, smoothstep } = MathUtils;
const V = () => new Vector3();
const wp = (o) => o.getWorldPosition(V());
const pos = (o) => (o.isVector3 ? o.clone() : wp(o));
export function shoePhase(off, index) {
  const t = clamp(off * 2 - index, 0, 1);
  const ramp = (a, b) => smoothstep(t, a, b);
  return {
    t,
    bend: ramp(0.04, 0.37) * (1 - ramp(0.74, 1)),
    lift: ramp(0, 0.31) * (1 - ramp(0.62, 0.83)),
    hold: ramp(0.18, 0.37) * (1 - ramp(0.64, 0.78)),
    curl: ramp(0.28, 0.39) * (1 - ramp(0.6, 0.7)),
    u: ramp(0.42, 0.62),
    fall: ramp(0.62, 0.83),
  };
}

// One reversible timeline. Only consume dt once, even across phase boundaries.
export function createInteraction(durations = {}) {
  const times = {
    seat: 1.1,
    off: 5,
    recline: 1.65,
    sleep: 2.08,
    wake: 0.8,
    rise: 1.55,
    stand: 1.12,
    ...durations,
  };
  if (Object.values(times).some((t) => !Number.isFinite(t) || t <= 0))
    throw Error("Invalid duration");
  const s = { seat: 0, off: 0, recline: 0, sleep: 0 };
  let intent = "stand";
  const goals = {
    stand: [0, 0, 0, 0],
    sit: [1, 0, 0, 0],
    bare: [1, 1, 0, 0],
    lie: [1, 1, 1, 0],
    sleep: [1, 1, 1, 1],
  };
  const keys = Object.keys(s);
  function command(name) {
    if (name === "wake") name = "stand";
    if (name === "toggle") name = intent === "bare" ? "sit" : "bare";
    if (!Object.hasOwn(goals, name)) throw Error("Unknown action " + name);
    intent = name;
  }
  function tick(dt) {
    if (!Number.isFinite(dt) || dt < 0) throw Error("Invalid dt");
    let phase = intent;
    for (const i of [3, 2, 1, 0, 0, 1, 2, 3].entries()) {
      const [order, j] = i,
        k = keys[j],
        dir = order < 4 ? -1 : 1;
      const distance = (goals[intent][j] - s[k]) * dir;
      if (distance <= 0) continue;
      const name = dir > 0 ? k : ["stand", "off", "rise", "wake"][j],
        duration = times[name];
      if (dt >= distance * duration) {
        dt -= distance * duration;
        s[k] = goals[intent][j];
        continue;
      }
      s[k] += (dir * dt) / duration;
      phase = (
        dir > 0
          ? ["sitting", "removing", "lying", "fallingAsleep"]
          : ["standing", "puttingOn", "sittingUp", "waking"]
      )[j];
      break;
    }
    return {
      ...s,
      intent,
      phase,
      feet: [shoePhase(s.off, 0), shoePhase(s.off, 1)],
    };
  }
  return {
    command,
    tick,
    reset() {
      for (const k of keys) s[k] = 0;
      intent = "stand";
    },
  };
}

export function bindNodes(root, mapping) {
  const names = new Map();
  root.traverse((o) => {
    if (o.name) names.set(o.name, names.has(o.name) ? null : o);
  });
  return Object.fromEntries(
    Object.entries(mapping).map(([key, value]) => {
      const node = value?.isObject3D ? value : names.get(value);
      if (!node)
        throw Error("Missing or ambiguous binding: " + key + " / " + value);
      return [key, node];
    }),
  );
}

// Bind a root and a set of joint orientations to project-provided pose anchors.
export function poseTrack(root, joints, poses) {
  const start = [root, ...joints].map((o) => o.quaternion.clone()),
    origin = root.position.clone();
  return (state) => {
    const weights = [state.seat, state.recline];
    root.position.copy(origin);
    [root, ...joints].forEach((o, i) => o.quaternion.copy(start[i]));
    for (const [i, key] of ["sit", "lie"].entries()) {
      const pose = poses[key];
      if (!pose) continue;
      root.position.lerp(
        root.parent
          ? root.parent.worldToLocal(wp(pose.anchor))
          : wp(pose.anchor),
        weights[i],
      );
      const q = pose.anchor.getWorldQuaternion(new Quaternion());
      if (root.parent)
        q.premultiply(
          root.parent.getWorldQuaternion(new Quaternion()).invert(),
        );
      root.quaternion.slerp(q, weights[i]);
      for (const [j, rotation] of (pose.rotations ?? []).entries())
        if (rotation) joints[j].quaternion.slerp(rotation, weights[i]);
    }
    root.updateWorldMatrix(true, true);
  };
}

function aim(a, b, target) {
  const from = wp(b).sub(wp(a)).normalize(),
    to = target.clone().sub(wp(a)).normalize();
  if (!from.lengthSq() || !to.lengthSq()) return;
  const par =
    a.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
  const delta = new Quaternion().setFromUnitVectors(from, to);
  a.quaternion
    .premultiply(par.clone().invert().multiply(delta).multiply(par))
    .normalize();
  a.updateWorldMatrix(true, true);
}
function clearance(a, b, obstacles, radius) {
  let gap = Infinity;
  const line = new Line3(a, b),
    tmp = V();
  for (const o of obstacles) {
    const p = o.center;
    gap = Math.min(
      gap,
      line.closestPointToPoint(p, true, tmp).distanceTo(p) - o.radius - radius,
    );
  }
  return gap;
}
export function meshObstacles(mesh, stride = 12, radius = 0.012) {
  if (!Number.isInteger(stride) || stride < 1) throw Error("Invalid stride");
  mesh.updateWorldMatrix(true, false);
  mesh.updateMatrixWorld(true);
  const out = [];
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += stride)
    out.push({
      center: mesh.getVertexPosition(i, V()).applyMatrix4(mesh.matrixWorld),
      radius,
    });
  return out;
}

// All goal positions are world space. Pole is a world-space direction.
export function createIK({ upper, elbow, hand, radius = 0.035 }) {
  let previous = 0;
  return {
    reset() {
      previous = 0;
    },
    solve(target, pole, obstacles = [], weight = 1, dt = 1 / 60) {
      const a = wp(upper),
        b = wp(elbow),
        c = wp(hand),
        goal = c.clone().lerp(pos(target), clamp(weight, 0, 1));
      const l = a.distanceTo(b),
        r = b.distanceTo(c);
      if (Math.min(l, r) < 1e-6) throw Error("Degenerate IK chain");
      const dir = goal.clone().sub(a),
        d = clamp(dir.length(), Math.abs(l - r) + 1e-7, l + r - 1e-7);
      if (dir.lengthSq() < 1e-12) dir.subVectors(b, a);
      dir.normalize();
      const end = a.clone().addScaledVector(dir, d),
        axis = pole.clone().addScaledVector(dir, -pole.dot(dir));
      if (axis.lengthSq() < 1e-10)
        axis.crossVectors(
          dir,
          Math.abs(dir.y) < 0.9 ? V().set(0, 1, 0) : V().set(1, 0, 0),
        );
      axis.normalize();
      const along = (d * d + l * l - r * r) / (2 * d),
        h = Math.sqrt(Math.max(0, l * l - along * along));
      const candidate = (t) =>
        a
          .clone()
          .addScaledVector(dir, along)
          .addScaledVector(axis.clone().applyAxisAngle(dir, t), h);
      const gap = (e) =>
        Math.min(
          clearance(a, e, obstacles, radius),
          clearance(e, end, obstacles, radius),
        );
      let best = Infinity,
        angle = 0;
      for (let j = -6; j <= 6; j++) {
        const t = j * 0.25,
          penalty = Math.max(0, -gap(candidate(t))) / Math.max(radius, 0.001);
        const cost =
          penalty * penalty + 0.018 * t * t + 0.012 * (previous - t) ** 2;
        if (cost < best) {
          angle = t;
          best = cost;
        }
      }
      previous += (angle - previous) * (1 - Math.exp(-dt * 22));
      if (weight > 0) {
        const e = candidate(previous);
        aim(upper, elbow, b.clone().lerp(e, clamp(weight, 0, 1)));
        aim(elbow, hand, end);
      }
      const actual = wp(hand),
        mid = wp(elbow);
      return {
        error: actual.distanceTo(goal),
        gap: Math.min(
          clearance(a, mid, obstacles, radius),
          clearance(mid, actual, obstacles, radius),
        ),
        angle: previous,
      };
    },
  };
}

// Project supplies anchors in its own scene. shoe is a separate movable prop.
export function reachShoe(
  chain,
  phase,
  {
    park,
    ankle,
    drop,
    pole,
    side,
    arc = 0.1,
    shoe,
    gripPoint,
    obstacles = [],
    weight = 1,
  },
  dt,
) {
  const approach = smoothstep(phase.bend, 0, 0.82) * (1 - phase.hold);
  const target = pos(park).lerp(
    pos(ankle).lerp(pos(drop), phase.u),
    phase.hold,
  );
  target.addScaledVector(side.clone().normalize(), arc * approach);
  const result = chain.solve(target, pole, obstacles, weight, dt);
  if (shoe) {
    const p = pos(ankle)
      .lerp(pos(gripPoint), smoothstep(phase.u, 0, 0.32))
      .lerp(pos(drop), phase.fall);
    shoe.position.copy(shoe.parent ? shoe.parent.worldToLocal(p) : p);
  }
  return result;
}
