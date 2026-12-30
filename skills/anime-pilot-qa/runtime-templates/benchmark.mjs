// Invoke in a foreground browser. draw must render the requested camera.
export async function benchmark(
  renderer,
  draw,
  {
    sizes = [
      [2560, 1440],
      [3840, 2160],
    ],
    warm = 30,
    frames = 120,
    periods = [0, 1, 2],
    prepare = () => {},
    stats,
    readback = false,
    check = () => {},
    raf = requestAnimationFrame,
  } = {},
) {
  if (!Number.isInteger(frames) || frames < 2)
    throw RangeError("Invalid frame count");
  const gl = renderer.getContext(),
    size = renderer.getSize({
      set(x, y) {
        return { x, y };
      },
    }),
    ratio = renderer.getPixelRatio();
  const rows = [],
    pixel = new Uint8Array(4);
  try {
    renderer.setPixelRatio(1);
    for (const [width, height] of sizes)
      for (const phase of periods) {
        renderer.setSize(width, height, false);
        await prepare({ width, height, phase });
        const times = [],
          swaps = [];
        let cycle = stats?.cycles;
        for (let i = -warm; i <= frames; i++) {
          await new Promise(raf);
          const now = performance.now();
          draw({ width, height, phase, i });
          if (readback)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (i >= 0) {
            times.push(now);
            if (stats && stats.cycles !== cycle) swaps.push(now);
          }
          cycle = stats?.cycles;
        }
        if (
          gl.drawingBufferWidth !== width ||
          gl.drawingBufferHeight !== height ||
          gl.isContextLost() ||
          gl.getError() !== gl.NO_ERROR
        )
          throw Error("Invalid buffer or WebGL state");
        await check();
        const dt = times
          .slice(1)
          .map((t, i) => t - times[i])
          .sort((a, b) => a - b);
        const total = times.at(-1) - times[0];
        if (!(total > 0)) throw Error("Invalid timing");
        rows.push({
          width,
          height,
          phase,
          readback,
          fps: (1000 * frames) / total,
          p95: dt[Math.ceil(0.95 * frames) - 1],
          interval:
            swaps.length > 1
              ? (swaps.at(-1) - swaps[0]) / (swaps.length - 1)
              : null,
        });
      }
    return rows;
  } finally {
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.x, size.y, false);
  }
}
