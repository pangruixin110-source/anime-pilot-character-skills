// Serve only the exported demo and Three.js in an isolated test project.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const puppeteer = createRequire(import.meta.url)(
  process.env.PUPPETEER_MODULE || "puppeteer-core",
);
const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  if (
    !/^\/(pilot|node_modules\/three)\/[\w/.-]+$/.test(path) ||
    path.includes("..")
  )
    return res.writeHead(404).end();
  try {
    const data = await readFile("." + path);
    res.setHeader(
      "Content-Type",
      path.endsWith(".html") ? "text/html" : "application/javascript",
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME,
    args: ["--enable-gpu", "--disable-frame-rate-limit", "--disable-gpu-vsync"],
  });
  for (const scene of [0, 1]) {
    const p = await browser.newPage(),
      errors = [];
    await p.setViewport({ width: 960, height: 540 });
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") {
        errors.push(m.text());
        console.error(m.text().slice(0, 550));
      }
    });
    await p.goto(
      "http://127.0.0.1:" +
        server.address().port +
        "/pilot/index.html?scene=" +
        scene,
    );
    await p.waitForFunction(() => !!window.lab, { timeout: 20000 });
    const result = await p.evaluate(async () => {
      const { api, renderer, camera, scene, draw, grove } = window.lab;
      renderer.setAnimationLoop(null);
      const gl = renderer.getContext();
      const { benchmark } = await import("./benchmark.mjs");
      const captures = [];
      const rows = await benchmark(
        renderer,
        ({ i }) => {
          camera.position.x += 0.001 * Math.cos(i);
          draw();
        },
        {
          readback: true,
          warm: 30,
          frames: 120,
          stats: api.stats,
          prepare({ phase }) {
            api.setPhase(phase, true);
            api.update(camera, 0, { force: true });
          },
          check() {
            if (captures.length >= 3) return;
            const c = document.createElement("canvas");
            c.width = 960;
            c.height = 540;
            c.getContext("2d").drawImage(
              renderer.domElement,
              0,
              0,
              c.width,
              c.height,
            );
            captures.push(c.toDataURL("image/jpeg", 0.92).split(",")[1]);
          },
        },
      );
      const stats = { ...api.stats },
        count = grove.userData.count;
      const source = window.lab.actor.children[0].material;
      api.dispose();
      if (
        source !== window.lab.actor.children[0].material ||
        scene.environment !== null
      )
        throw Error("State not restored");
      if (scene.getObjectByName("PilotSky")) throw Error("Sky leaked");
      return {
        captures,
        rows,
        stats,
        count,
        gl: gl.getError(),
        gpu: gl.getExtension("WEBGL_debug_renderer_info")
          ? gl.getParameter(
              gl.getExtension("WEBGL_debug_renderer_info")
                .UNMASKED_RENDERER_WEBGL,
            )
          : "unknown",
      };
    });
    const { captures, ...report } = result;
    assert.deepEqual(errors, []);
    assert.equal(report.gl, 0);
    assert.ok(report.stats.cycles > 1 && report.count > 0);
    assert.equal(report.rows.length, 6);
    assert.equal(new Set(captures).size, 3);
    for (const [i, img] of captures.entries()) {
      assert.ok(img.length > 12000);
      await writeFile(
        "scene-" + scene + "-" + i + ".jpg",
        Buffer.from(img, "base64"),
      );
    }
    await writeFile(
      "scene-" + scene + ".json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      scene,
      report.gpu,
      report.rows.map((r) => Math.round(r.fps)),
      report.stats,
    );
    await p.close();
  }
} finally {
  await browser?.close();
  server.close();
}
