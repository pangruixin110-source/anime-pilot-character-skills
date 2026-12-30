import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { gzipSync } from "node:zlib";
import { volume } from "../skills/anime-pilot-interactive-rooms/runtime-templates/probes.mjs";
import {
  weights,
  pointLoop,
  grass,
  terrain,
  groundSampler,
  instances,
  woodland,
  unpack,
  createRender,
} from "../skills/anime-pilot-interactive-rooms/runtime-templates/render.mjs";
import { bindToonLight } from "../skills/anime-pilot-character-viewer/runtime-templates/toon-light.mjs";
import { benchmark } from "../skills/anime-pilot-qa/runtime-templates/benchmark.mjs";

test("XZY irradiance interpolation at translated bounds and phase boundaries", () => {
  const spec = {
    size: [2, 1, 1],
    min: [5, 0, 3],
    extent: [2, 4, 4],
    bytes: new Uint8Array(18),
  };
  spec.bytes[0] = 192;
  spec.bytes[6 + 1] = 192;
  spec.bytes[12 + 2] = 192;
  const v = volume(spec, true);
  assert.deepEqual(
    v.sample(new T.Vector3(6, 2, 5), weights(0.5)).toArray(),
    [0.25, 0.25, 0],
  );
  assert.deepEqual(
    v.sample(new T.Vector3(5, 0, 3), weights(2)).toArray(),
    [0, 0, 1],
  );
  assert.equal(v.sample(new T.Vector3(9, 0, 3), weights(1)).length(), 0);
  assert.equal(v.tex.image.data.length, 24);
  assert.throws(() => volume({ ...spec, bytes: new Uint8Array(2) }, true));
  assert.throws(() => weights(3));
  v.dispose();
});
test("gzip and typed bytes", async () => {
  const a = Uint8Array.of(3, 1, 4, 1, 5);
  assert.deepEqual(await unpack(gzipSync(a).toString("base64")), a);
  assert.deepEqual(await unpack(a, false), a);
  await assert.rejects(unpack(a));
});
test("point lights leave global Three shader and shadow fallback intact", () => {
  const stock = T.ShaderChunk.lights_fragment_begin;
  assert.ok(pointLoop().includes("continue; RE_Direct"));
  assert.ok(pointLoop().includes("#if NUM_POINT_LIGHT_SHADOWS > 0"));
  assert.equal(T.ShaderChunk.lights_fragment_begin, stock);
  assert.equal(pointLoop("custom"), "custom");
});
test("terrain and sampled vegetation preserve the input mesh", () => {
  const m = new T.Mesh(new T.PlaneGeometry(12, 12, 4, 4).rotateX(-Math.PI / 2));
  m.position.set(12, 3, -7);
  const original = m.geometry.attributes.position.array.slice();
  const g = terrain(m, { height: (x, y, z) => y + 2 });
  assert.deepEqual(m.geometry.attributes.position.array, original);
  m.geometry = g;
  const at = groundSampler(m);
  assert.equal(at(12, -7), 5);
  assert.equal(at(100, 100), undefined);
  const options = { heightAt: at, bounds: [9, -10, 15, -4], count: 50 };
  const a = grass(options).geometry,
    b = grass(options).geometry;
  assert.ok(a.index.count > 0);
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  const tree = new T.Mesh(new T.BoxGeometry(1, 2, 1));
  assert.equal(
    instances(
      tree,
      [
        [12, -7, 2],
        [100, 100, 3],
      ],
      at,
    ).children[0].count,
    1,
  );
  assert.throws(() => instances(tree, [], at, 0));
  const grove = woodland({
    heightAt: () => 1,
    phase: { value: 0 },
    center: [0, 0],
    radius: [12, 18],
    clusters: 4,
  });
  assert.ok(grove.userData.count > 0);
});
test("toon shader adapter handles arrays and restores original uniforms", () => {
  const src = new T.ShaderMaterial({
    uniforms: {
      uKey: { value: new T.Vector3() },
      uIsFace: { value: 0 },
      uIsPupil: { value: 0 },
    },
    fragmentShader: "gl_FragColor = vec4(c, 1.0);",
  });
  const actor = new T.Mesh(new T.BoxGeometry(), [src, src]);
  const bridge = bindToonLight(actor);
  assert.equal(bridge.count, 1);
  bridge.update({
    weights: weights(0),
    ray: new T.Vector3(0, 1, 0),
    bounce: new T.Vector3(),
  });
  assert.equal(actor.material[1].uniforms.uKey.value.y, 1);
  assert.equal(src.uniforms.uKey.value.y, 0);
  bridge.dispose();
  assert.equal(actor.material[0], src);
});
test("render adapter restores materials and environment after failure", () => {
  const scene = new T.Scene(),
    world = new T.Group();
  scene.add(world);
  const mat = new T.MeshStandardMaterial(),
    m = new T.Mesh(new T.BoxGeometry(), [mat, mat]);
  world.add(m);
  const renderer = {
    isWebGLRenderer: true,
    toneMapping: 0,
    toneMappingExposure: 0.8,
  };
  const args = { scene, renderer, world, reflections: false };
  assert.throws(
    () =>
      createRender({
        ...args,
        surface() {
          throw Error("bad mapping");
        },
      }),
    /bad mapping/,
  );
  assert.equal(renderer.toneMappingExposure, 0.8);
  const api = createRender(args);
  assert.notEqual(m.material[0], mat);
  api.setPhase(2, true);
  api.update(new T.PerspectiveCamera());
  assert.equal(renderer.toneMappingExposure, 1.11);
  api.dispose();
  api.dispose();
  assert.equal(m.material[0], mat);
  assert.equal(scene.children.length, 1);
});
test("benchmark restores the drawing buffer on error", async () => {
  let ratio = 2,
    size = [];
  const renderer = {
    getContext: () => ({}),
    getPixelRatio: () => ratio,
    getSize: () => ({ x: 800, y: 600 }),
    setPixelRatio: (v) => (ratio = v),
    setSize: (x, y) => (size = [x, y]),
  };
  await assert.rejects(
    benchmark(
      renderer,
      () => {
        throw Error("render failed");
      },
      { raf: (fn) => fn() },
    ),
    /render failed/,
  );
  assert.equal(ratio, 2);
  assert.deepEqual(size, [800, 600]);
});

test("light pool uses world positions without mutating fixtures", async () => {
  const { lightPool } = await import(
    "../skills/anime-pilot-interactive-rooms/runtime-templates/render.mjs"
  );
  const scene = new T.Scene(),
    points = [
      [10, 3, 0],
      [1, 3, 0],
    ];
  const pool = lightPool(scene, points, { count: 1 });
  assert.equal(pool.lamps[0].position.x, 1);
  pool.update(new T.Vector3(12, 0, 0));
  assert.equal(pool.lamps[0].position.x, 10);
  pool.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(points[0][0], 10);
});
