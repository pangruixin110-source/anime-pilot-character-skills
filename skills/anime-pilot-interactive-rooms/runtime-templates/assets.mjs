import * as T from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

export async function unpack(encoded, gzip = true) {
  const a =
    typeof encoded === "string"
      ? (Uint8Array.fromBase64?.(encoded) ??
        Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)))
      : encoded;
  if (!gzip) return a;
  return new Uint8Array(
    await new Response(
      new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
}

// URLs may be relative, blob: or embedded data:. The caller owns returned textures.
export async function loadAssets({ hdr, maps = {}, buffers = {} }) {
  const cache = new Map(),
    loader = new T.TextureLoader();
  function texture(url, color) {
    const key = JSON.stringify([url, color]);
    if (!cache.has(key))
      cache.set(
        key,
        loader.loadAsync(url).then((t) => {
          t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
          t.wrapS = t.wrapT = T.RepeatWrapping;
          return t;
        }),
      );
    return cache.get(key);
  }
  const entries = async (obj, fn) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(obj).map(async ([k, v]) => [k, await fn(v, k)]),
      ),
    );
  const [environment, materials, data] = await Promise.all([
    hdr ? new RGBELoader().loadAsync(hdr) : null,
    entries(maps, (set) =>
      entries(set, (url, key) =>
        texture(url, ["map", "emissiveMap"].includes(key)),
      ),
    ),
    entries(buffers, (v) => unpack(v.data, v.gzip)),
  ]);
  return {
    environment,
    materials,
    data,
    dispose() {
      environment?.dispose();
      for (const t of cache.values()) t.then((a) => a.dispose());
    },
  };
}

// Four orthographic views from two static Y-up tree prototypes.
export function treeAtlas(renderer, trees, size = 512) {
  if (trees.length !== 2) throw Error("Expected two prototypes");
  const target = new T.WebGLRenderTarget(size * 4, size, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const prev = renderer.getRenderTarget(),
    face = renderer.getActiveCubeFace(),
    level = renderer.getActiveMipmapLevel();
  const color = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha();
  try {
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    trees.forEach((tree, j) => {
      const scene = new T.Scene(),
        root = tree.clone(true);
      scene.add(root);
      const box = new T.Box3().setFromObject(root),
        center = box.getCenter(new T.Vector3());
      const s = Math.max(...box.getSize(new T.Vector3()).toArray()) * 0.54;
      if (!(s > 0)) throw Error("Empty tree");
      const sun = new T.DirectionalLight(0xffeed6, 2.2);
      sun.position.set(-1, 2, 1);
      scene.add(new T.HemisphereLight(0xfff7ec, 0x86785e, 1.65), sun);
      for (let i = 0; i < 2; i++) {
        const camera = new T.OrthographicCamera(-s, s, s, -s, 0.001, s * 8);
        camera.position.copy(center);
        camera.position[i ? "x" : "z"] += s * 4;
        camera.lookAt(center);
        target.viewport.set((j * 2 + i) * size, 0, size, size);
        target.scissor.copy(target.viewport);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      }
    });
    return target;
  } catch (e) {
    target.dispose();
    throw e;
  } finally {
    renderer.setRenderTarget(prev, face, level);
    renderer.setClearColor(color, alpha);
  }
}
