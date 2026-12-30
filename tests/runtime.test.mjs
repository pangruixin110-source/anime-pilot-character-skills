import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  createInteraction,
  bindNodes,
  createIK,
  meshObstacles,
} from "../skills/anime-pilot-action-ik/runtime-templates/actions.mjs";
import {
  bindCloth,
  cloth,
  particleLayer,
  surface,
  sampleHeight,
  sweptSphere,
  capsule,
} from "../skills/anime-pilot-cloth-contact/runtime-templates/cloth.mjs";
import { createAudit } from "../skills/anime-pilot-qa/runtime-templates/contact.mjs";
import { attach } from "../skills/anime-pilot-control/examples/interaction.mjs";
const v = (...a) => new T.Vector3(...a);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " vs " + b);
function rig(prefix, length) {
  const actor = new T.Group(),
    bones = ["A", "B", "C"].map((n) => {
      const o = new T.Bone();
      o.name = prefix + n;
      return o;
    });
  actor.add(bones[0]);
  bones[0].add(bones[1]);
  bones[1].add(bones[2]);
  bones[1].position.x = bones[2].position.x = length;
  const g = new T.PlaneGeometry(0.3, 0.3, 2, 2);
  g.setAttribute(
    "skinIndex",
    new T.Uint16BufferAttribute(new Array(36).fill(0), 4),
  );
  g.setAttribute(
    "skinWeight",
    new T.Float32BufferAttribute(
      Array.from({ length: 9 }, () => [1, 0, 0, 0]).flat(),
      4,
    ),
  );
  const garment = new T.SkinnedMesh(g, new T.MeshStandardMaterial());
  const root = new T.Bone();
  garment.add(root);
  garment.bind(new T.Skeleton([root]));
  actor.add(garment);
  return { actor, bones, garment };
}
test("interruption reverses safely, both feet, manual toggle and sleep", () => {
  const a = createInteraction();
  a.command("sleep");
  const s = a.tick(2.4);
  assert.ok(s.feet[0].hold > 0 && s.feet[1].hold === 0);
  a.command("wake");
  assert.equal(a.tick(8).phase, "stand");
  for (const name of ["sit", "toggle", "toggle", "lie", "sleep", "wake"]) {
    a.command(name);
    const r = a.tick(15);
    assert.equal(
      r.phase,
      { toggle: r.off ? "bare" : "sit", wake: "stand" }[name] ?? name,
    );
  }
  assert.throws(() => a.tick(-1));
});
test("pole steers around obstacle and retains hand target", () => {
  const { actor, bones } = rig("r", 1);
  const ik = createIK({
    upper: bones[0],
    elbow: bones[1],
    hand: bones[2],
    radius: 0.08,
  });
  const target = v(1.5, 0, 0),
    pole = v(0, 1, 0),
    obs = [{ center: v(0.75, Math.sqrt(1 - 0.75 ** 2), 0), radius: 0.14 }];
  let r;
  for (let i = 0; i < 40; i++) r = ik.solve(target, pole, obs);
  assert.ok(r.gap > 0 && Math.abs(r.angle) > 0.2);
  close(r.error, 0);
  assert.ok(ik.solve(v(8, 0, 0), v(1, 0, 0)).error > 5);
  assert.throws(() => bindNodes(actor, { hand: "missing" }));
});
for (const [prefix, len, yaw, origin] of [
  ["alpha", 0.3, 0, v()],
  ["beta", 0.52, 1.2, v(8, 2, -6)],
]) {
  test("full cycle, renamed bones and transformed furniture: " + prefix, () => {
    const { actor, bones, garment } = rig(prefix, len);
    const frame = new T.Group();
    frame.rotation.y = yaw;
    frame.position.copy(origin);
    const mattress = new T.Mesh(new T.BoxGeometry(2, 0.2, 2));
    mattress.position.y = -0.1;
    frame.add(mattress);
    const anchor = (y) => {
      const a = new T.Group();
      a.position.y = y;
      frame.add(a);
      return a;
    };
    const poses = {
      sit: { anchor: anchor(0.07), rotations: [] },
      lie: { anchor: anchor(0.04), rotations: [] },
    };
    const home = garment.geometry;
    const point = (x, y, z) =>
      frame.localToWorld(v(x, y, z).multiplyScalar(len));
    const bed = { frame, width: 1.8, length: 1.8 };
    bed.height = sampleHeight(frame, [mattress], { ...bed, n: 6 });
    const mapping = {
      upper: prefix + "A",
      elbow: prefix + "B",
      hand: prefix + "C",
    };
    const app = attach({
      actor,
      garment,
      poses,
      bed,
      pin: (i) => i < 3,
      arms: [
        {
          bones: mapping,
          index: 0,
          radius: 0.015,
          targets: () => ({
            park: point(0.8, 0.9, 0),
            ankle: point(1, 0.42, 0.1),
            drop: point(1, 0.7, 0.1),
            pole: v(0, 1, 0),
            side: v(1, 0, 0),
            arc: 0.03,
          }),
        },
      ],
    });
    let contacts = 0,
      grips = 0;
    for (const [cmd, expected] of [
      ["sit", "sit"],
      ["toggle", "bare"],
      ["toggle", "sit"],
      ["sleep", "sleep"],
      ["wake", "stand"],
    ]) {
      app.command(cmd);
      let r;
      for (let i = 0; i < 900; i++) {
        r = app.step();
        contacts += r.cloth.contacts;
        if (r.state.feet[0].hold === 1) {
          close(r.results[0].error, 0);
          grips++;
        }
        if (r.state.phase === expected) break;
      }
      assert.equal(r.state.phase, expected);
      if (expected !== "stand") {
        const m = app.measure().surfaces.garment;
        assert.ok(m.sampled === 9 && m.penetrating === 0, JSON.stringify(m));
      }
    }
    assert.ok(grips > 0 && contacts > 0);
    assert.equal(meshObstacles(garment, 1).length, 9);
    app.dispose();
    assert.equal(garment.geometry, home);
    assert.equal(home.hasAttribute("pilotDelta"), false);
  });
}
test("BVH detects actual crossing and clears after movement", () => {
  const a = new T.Mesh(new T.PlaneGeometry()),
    b = a.clone();
  b.rotation.x = 1;
  const audit = createAudit({ a, b }, [["a", "b"]]);
  assert.ok(audit.measure().crossings[0].count > 0);
  b.position.y = 4;
  assert.equal(audit.measure().crossings[0].count, 0);
  assert.equal(
    audit.measure(surface(new T.Group(), { width: 0.1, length: 0.1 })).surfaces
      .a.peak,
    null,
  );
  audit.dispose();
});
test("pins, capsule, interlayer and moving-sphere sweep", () => {
  const s = cloth({
    points: [v(), v(1, 0, 0), v(0, 0, 1)],
    triangles: [0, 1, 2],
    weights: [0, 1, 1],
  });
  for (let i = 0; i < 60; i++) s.step(1 / 60);
  close(s.points[0].length(), 0);
  const p = v(0.001, 0, 0),
    layer = particleLayer([v()], 0.1);
  layer.update();
  layer.project(p, 0.005);
  close(p.x, 0.105);
  const c = capsule(v(0, -1, 0), v(0, 1, 0), 0.2);
  c.update();
  c.project(p, 0);
  close(p.x, 0.2);
  close(sweptSphere(v(-1, 0, 0), v(1, 0, 0), v(), v(), 0.2), 0.4);
  assert.equal(sweptSphere(v(-1, 1, 0), v(1, 1, 0), v(), v(), 0.2), null);
});

import { createQuilt } from "../skills/anime-pilot-cloth-contact/runtime-templates/quilt.mjs";
import { movingSphere } from "../skills/anime-pilot-cloth-contact/runtime-templates/cloth.mjs";
test("quilt follows a moving support, retracts and releases resources", () => {
  const frame = new T.Group();
  frame.rotation.y = 0.8;
  let h = 0.1;
  const q = createQuilt(frame, {
    width: 1,
    length: 2,
    n: 8,
    support: (x, z) => (Math.abs(x) < 0.3 ? h : 0),
  });
  for (let i = 1; i <= 60; i++) {
    h += 0.002;
    q.step(i / 60);
  }
  assert.ok(q.mesh.geometry.attributes.position.getY(40) >= h);
  q.step(0);
  assert.equal(q.mesh.visible, false);
  q.dispose();
  assert.equal(frame.children.length, 0);
});
test("sweep prevents a fast point from crossing the collider", () => {
  const c = movingSphere(v(), 0.1),
    p = v(1, 0, 0);
  c.update();
  c.project(p, 0, v(-1, 0, 0));
  close(p.x, -0.1);
});
import { orbitViews } from "../skills/anime-pilot-qa/runtime-templates/contact.mjs";
test("orbit keeps live camera unchanged and covers 12 directions", () => {
  const camera = new T.PerspectiveCamera(),
    center = v(1, 2, 3);
  const views = orbitViews(camera, center, { radius: 3 });
  assert.equal(
    new Set(views.map((c) => c.position.toArray().join(","))).size,
    12,
  );
  for (const c of views) close(c.position.distanceTo(center), 3);
  close(camera.position.length(), 0);
});
test("shoe prop follows its hand and returns to the ankle on reversal", async () => {
  const { reachShoe, shoePhase } = await import(
    "../skills/anime-pilot-action-ik/runtime-templates/actions.mjs"
  );
  const { bones } = rig("test", 1);
  const chain = createIK({ upper: bones[0], elbow: bones[1], hand: bones[2] });
  const shoe = new T.Object3D(),
    anchor = new T.Group();
  anchor.position.x = 5;
  anchor.add(shoe);
  const opt = {
    park: v(1, 0, 0),
    ankle: v(1, -0.5, 0),
    drop: v(1.1, -0.4, 0.2),
    pole: v(0, 0, 1),
    side: v(1, 0, 0),
    shoe,
    gripPoint: bones[2],
  };
  for (const [off, goal] of [
    [0, opt.ankle],
    [0.27, bones[2]],
    [1, opt.drop],
    [0, opt.ankle],
  ]) {
    reachShoe(chain, shoePhase(off, 0), opt, 1 / 60);
    close(
      shoe
        .getWorldPosition(v())
        .distanceTo(goal.isVector3 ? goal : goal.getWorldPosition(v())),
      0,
    );
  }
});
