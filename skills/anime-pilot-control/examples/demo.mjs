import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createRender,
  instances,
  treeAtlas,
  grass,
  woodland,
  terrain,
  groundSampler,
} from "./render.mjs";
const alternate = location.search.includes("scene=1"),
  scene = new T.Scene(),
  world = new T.Group();
const renderer = new T.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
const camera = new T.PerspectiveCamera(53, 1, 0.05, 120);
camera.position.set(alternate ? -5 : 5, 3.1, 7);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.3, 0);
controls.update();
const resize = () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
onresize = resize;
resize();
scene.add(world);
const phase = { value: 0 },
  sunDirection = { value: new T.Vector3() },
  V = T.Vector3;
function mesh(parent, g, color, x, y, z, kind) {
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ color, roughness: 0.68 }),
  );
  m.position.set(x, y, z);
  m.userData.kind = kind;
  parent.add(m);
  return m;
}
const box = (parent, x, y, z, w, h, d, c, k) =>
  mesh(parent, new T.BoxGeometry(w, h, d), c, x, y, z, k);
const plane = new T.PlaneGeometry(92, 92, 64, 64).rotateX(-Math.PI / 2);
const floor = mesh(world, plane, 0x697b3e, 0, -0.08, 0);
floor.geometry = terrain(floor, {
  height: (x, y, z) =>
    y +
    T.MathUtils.smoothstep(Math.hypot(x, z), 9, 39) *
      (2 + Math.sin(x * 0.33) + Math.sin(z * 0.4)),
});
const heightAt = groundSampler(floor);
box(world, 0, 0, 0, 7, 0.2, 5, alternate ? 0x936d53 : 0xdac4a1, "floor");
for (const x of [-3, 3])
  for (const z of [-2, 2]) box(world, x, 1.8, z, 0.16, 3.6, 0.16, 0x73462c);
if (alternate) {
  box(world, 0, 3.7, 0, 7.4, 0.18, 5.8, 0xddd6ca);
  box(world, 0, 1.8, -2.2, 6, 3.6, 0.14, 0xfaf3df);
  box(world, 2.9, 1.7, 0, 0.1, 3.2, 3.8, 0x9cc6cc, "glass");
} else
  for (let x = -3; x <= 3; x += 0.5)
    box(world, x, 3.65, 0, 0.14, 0.15, 5.2, 0xb57b48);
box(world, -1.7, 0.43, -0.65, 2, 0.65, 1, 0x80533e, "leather");
box(world, -1.7, 1, -1, 2, 0.6, 0.28, 0x875438, "leather");
mesh(
  world,
  new T.SphereGeometry(0.47, 32, 24),
  0xb9ad97,
  2,
  0.6,
  -0.5,
  "metal",
);
const actor = new T.Group();
scene.add(actor);
const body = mesh(
  actor,
  alternate ? new T.BoxGeometry(0.8, 1, 0.6) : new T.CapsuleGeometry(0.31, 0.5),
  alternate ? 0x468ea9 : 0xd95c32,
  0,
  0.68,
  0,
);
mesh(
  actor,
  alternate ? new T.BoxGeometry(0.61, 0.55, 0.59) : new T.SphereGeometry(0.33),
  0xffcb9b,
  0,
  1.52,
  0,
);
for (const x of [-0.12, 0.12])
  mesh(actor, new T.SphereGeometry(0.044), 0x262620, x, 1.56, 0.3);
const trees = [0, 1].map((i) => {
  const root = new T.Group();
  box(root, 0, 0.9, 0, 0.17, 1.8, 0.17, 0x66452b);
  for (let j = 0; j < 4; j++)
    mesh(
      root,
      i
        ? new T.ConeGeometry(1 - j * 0.14, 1.4, 12)
        : new T.IcosahedronGeometry(0.84 - j * 0.09, 1),
      j % 2 ? 0x4b812c : 0x819d31,
      i ? 0 : 0.4 * Math.sin(j * 2),
      1.65 + j * 0.45,
      i ? 0 : 0.37 * Math.cos(j * 2),
      "leaf",
    );
  return root;
});
const atlas = treeAtlas(renderer, trees, 256);
const grove = woodland({
  heightAt,
  atlas: atlas.texture,
  phase,
  sunDirection,
  center: [0, 0],
  radius: [18, 33],
  clusters: 45,
});
world.add(grove, grass({ heightAt, bounds: [-7, -5, -3.55, 4], count: 480 }));
trees.forEach((t, i) =>
  world.add(
    instances(
      t,
      [
        [i ? 6 : -6, -4, 7],
        [i ? 8 : -8, 2, 5],
      ],
      heightAt,
    ),
  ),
);
const lamp = new T.PointLight(0xffbc72, 12, 8);
lamp.position.set(0, 3, 1);
world.add(lamp);
const pixels = new Float32Array(128 * 64 * 4);
for (let i = 0; i < 128 * 64; i++) {
  const v = Math.floor(i / 128) / 64;
  pixels.set([0.22 + 0.28 * v, 0.23 + 0.55 * v, 0.2 + 0.99 * v, 1], i * 4);
}
const env = new T.DataTexture(pixels, 128, 64, T.RGBAFormat, T.FloatType);
env.needsUpdate = true;
const grid = { size: [2, 2, 2], min: [-6, -1, -6], extent: [12, 6, 12] };
const api = createRender({
  renderer,
  scene,
  world,
  actor,
  phase,
  sunDirection,
  environment: env,
  lamps: [lamp],
  bounce: {
    ...grid,
    bytes: Uint8Array.from({ length: 72 }, (_, i) =>
      i < 24 ? 64 : i < 48 ? 45 : 24,
    ),
  },
  occlusion: { ...grid, bytes: new Uint8Array(8).fill(40) },
  opening: {
    center: new V(3, 1.6, 0),
    right: new V(0, 0, 1),
    up: new V(0, 1, 0),
    halfSize: new T.Vector2(2, 1.5),
  },
  surface(m) {
    const k = m.userData.kind;
    return {
      leaf: k === "leaf",
      window: k === "floor",
      reflect: k === "leaf" ? null : k,
      pbr:
        k === "metal"
          ? { metalness: 0.92, roughness: 0.24 }
          : k === "glass"
            ? { transparent: true, opacity: 0.3, depthWrite: false }
            : null,
    };
  },
  onActor({ bounce }) {
    body.material.emissive.setRGB(bounce.x, bounce.y, bounce.z);
  },
});
document
  .querySelectorAll("button")
  .forEach((b, i) => (b.onclick = () => api.setPhase(i)));
await api.warmup(camera);
let last = performance.now();
function draw() {
  const now = performance.now();
  controls.update();
  api.update(camera, (now - last) / 1000);
  last = now;
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(draw);
window.lab = { api, renderer, camera, scene, world, actor, draw, grove, atlas };
