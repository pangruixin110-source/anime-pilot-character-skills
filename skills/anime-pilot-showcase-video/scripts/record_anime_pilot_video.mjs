import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { createRequire } from "node:module";
const projectRequire = createRequire(path.resolve("package.json"));
const CHROME_PATH = process.env.CHROME_PATH || (process.platform === "win32"
    ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
    : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");

const ASPECT_PRESETS = {
    "9:16": { width: 1080, height: 1920, farScale: 1.12, closeFar: 1.82, tile: "6x1", thumbW: 360, thumbH: 640 },
    "16:9": { width: 1920, height: 1080, farScale: 1.00, closeFar: 1.58, tile: "3x2", thumbW: 640, thumbH: 360 },
    "4:5":  { width: 1440, height: 1800, farScale: 1.06, closeFar: 1.72, tile: "6x1", thumbW: 400, thumbH: 500 },
    "1:1":  { width: 1080, height: 1080, farScale: 1.02, closeFar: 1.65, tile: "3x2", thumbW: 480, thumbH: 480 },
};

const PACE_LABELS = {
    Idle_Loop:   { zh: "待机", en: "IDLE" },
    Stroll_Loop: { zh: "漫步", en: "STROLL" },
    Walk_Loop:   { zh: "行走", en: "WALK" },
    Trot_Loop:   { zh: "快步", en: "TROT" },
    Jog_Loop:    { zh: "慢跑", en: "JOG" },
    Run_Loop:    { zh: "奔跑", en: "RUN" },
    Sprint_Loop: { zh: "冲刺", en: "SPRINT" },
    Jump_Loop:   { zh: "跳跃", en: "JUMP" },
};

const EXPR_LABELS = {
    Default: { zh: "默认", en: "DEFAULT" },
    Smile:   { zh: "微笑", en: "SMILE" },
    Happy:   { zh: "开心", en: "HAPPY" },
    Doya:    { zh: "傲娇", en: "DOYA" },
    Neko:    { zh: "猫嘴", en: "NEKO" },
    Jito:    { zh: "半眼", en: "JITO" },
};

function parseArgs(argv) {
    const args = {
        url: "http://127.0.0.1:4177/",
        aspect: "9:16",
        fps: 60,
        duration: 56,
        out: "",
        qaStrip: "",
    };
    for (let i = 2; i < argv.length; i++) {
        const k = argv[i];
        const v = argv[i + 1];
        if (k === "--url" && v) { args.url = v; i++; }
        else if (k === "--aspect" && v) { args.aspect = v; i++; }
        else if (k === "--fps" && v) { args.fps = Number(v) || 60; i++; }
        else if (k === "--duration" && v) { args.duration = Number(v) || 56; i++; }
        else if (k === "--out" && v) { args.out = path.resolve(v); i++; }
        else if (k === "--qa-strip" && v) { args.qaStrip = path.resolve(v); i++; }
    }
    const aspectSlug = args.aspect.replace(":", "x");
    if (!args.out) args.out = path.resolve(`showcase_${aspectSlug}_1080p_${args.fps}fps.mp4`);
    if (!args.qaStrip) {
        args.qaStrip = path.join(path.dirname(args.out), "comparison_report", `showcase_${aspectSlug}_qa_strip.png`);
    }
    return args;
}

function smoothstep(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function getChoreography(normSec, preset) {
    // Normalized to a 56-second master timeline so any --duration scales cleanly
    const sec = normSec * 56.0;
    const fs = preset.farScale;
    let pace = "Idle_Loop";
    let expr = "Default";
    let turn = 0.25;
    let up = 0.04;
    let far = 4.05 * fs;
    let lookY = 0.90;

    if (sec < 7.5) {
        const u = smoothstep(sec / 7.5);
        pace = "Idle_Loop";
        expr = sec < 3.2 ? "Default" : "Smile";
        turn = lerp(-0.28, 0.24, u);
        up = lerp(0.06, 0.03, u);
        far = lerp(4.32 * fs, 3.88 * fs, u);
        lookY = 0.90;
    } else if (sec < 19.0) {
        const local = sec - 7.5;
        const zoomIn = smoothstep(local / 2.2);
        const zoomOut = smoothstep((local - 9.8) / 1.7);
        const u = local / 11.5;
        pace = local < 0.6 ? "Idle_Loop" : "Walk_Loop";
        if (local < 3.5) expr = "Smile";
        else if (local < 7.0) expr = "Happy";
        else if (local < 10.0) expr = "Doya";
        else expr = "Smile";

        turn = lerp(0.24, -0.28, smoothstep(u));
        up = lerp(0.03, 0.02, u);
        far = lerp(3.88 * fs, preset.closeFar, zoomIn);
        lookY = lerp(0.90, 1.36, zoomIn);
        if (local > 9.8) {
            far = lerp(preset.closeFar, 4.10 * fs, zoomOut);
            lookY = lerp(1.36, 0.90, zoomOut);
        }
    } else if (sec < 28.0) {
        const u = (sec - 19.0) / 9.0;
        pace = "Walk_Loop";
        expr = "Smile";
        turn = -0.28 + u * Math.PI * 2;
        up = 0.04 + Math.sin(u * Math.PI) * 0.04;
        far = 4.10 * fs;
        lookY = 0.90;
    } else if (sec < 36.0) {
        const local = sec - 28.0;
        const u = smoothstep(local / 8.0);
        pace = local < 2.6 ? "Trot_Loop" : local < 5.2 ? "Jog_Loop" : "Run_Loop";
        expr = "Smile";
        turn = lerp(-0.28 + Math.PI * 2, Math.PI * 2 + 0.95, u);
        up = 0.04;
        far = lerp(4.10 * fs, 3.96 * fs, u);
        lookY = 0.89;
    } else if (sec < 44.5) {
        const local = sec - 36.0;
        const u = smoothstep(local / 8.5);
        pace = local < 3.5 ? "Run_Loop" : "Sprint_Loop";
        expr = local < 3.5 ? "Smile" : "Default";
        turn = lerp(Math.PI * 2 + 0.95, Math.PI * 2 - 0.62, u);
        up = 0.04 + Math.sin(u * Math.PI) * 0.03;
        far = lerp(3.96 * fs, 4.06 * fs, u);
        lookY = 0.88;
    } else if (sec < 49.5) {
        const local = sec - 44.5;
        const u = smoothstep(local / 5.0);
        pace = "Jump_Loop";
        expr = "Happy";
        turn = lerp(Math.PI * 2 - 0.62, Math.PI * 2 + 0.34, u);
        up = 0.05;
        far = 4.24 * fs;
        lookY = 0.94;
    } else {
        const local = sec - 49.5;
        const u = smoothstep(local / 6.5);
        pace = local < 3.0 ? "Walk_Loop" : "Idle_Loop";
        expr = "Smile";
        turn = lerp(Math.PI * 2 + 0.34, Math.PI * 2 + 0.14, u);
        up = lerp(0.05, 0.03, u);
        far = lerp(4.24 * fs, 3.86 * fs, u);
        lookY = 0.90;
    }

    return { pace, expr, cam: { turn, up, far, lookY } };
}

function badgeAlpha(sec, triggerSec, fadeIn = 0.40, hold = 2.10, fadeOut = 0.45) {
    if (triggerSec < 0) return 0;
    const dt = sec - triggerSec;
    if (dt < 0) return 0;
    if (dt < fadeIn) return smoothstep(dt / fadeIn);
    if (dt < fadeIn + hold) return 1;
    if (dt < fadeIn + hold + fadeOut) return 1 - smoothstep((dt - fadeIn - hold) / fadeOut);
    return 0;
}

async function main() {
    const args = parseArgs(process.argv);
    const preset = ASPECT_PRESETS[args.aspect];
    if (!preset) {
        throw new Error(`Unsupported --aspect "${args.aspect}". Choose one of: ${Object.keys(ASPECT_PRESETS).join(", ")}`);
    }

    fs.mkdirSync(path.dirname(args.out), { recursive: true });
    fs.mkdirSync(path.dirname(args.qaStrip), { recursive: true });

    const entry = process.env.PUPPETEER_PATH || projectRequire.resolve("puppeteer-core");
    const puppeteerMod = await import(pathToFileURL(entry).href);
    const puppeteer = puppeteerMod.default?.default ?? puppeteerMod.default ?? puppeteerMod;
    const totalFrames = Math.round(args.duration * args.fps);

    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: true,
        args: ["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: preset.width, height: preset.height, deviceScaleFactor: 1 });
    await page.goto(args.url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.animePilotViewer || window.sandronePilot), { timeout: 30000 });

    const startCam = getChoreography(0, preset).cam;
    await page.evaluate(({ fps, startCam }) => {
        const api = window.animePilotViewer || window.sandronePilot;
        const hideSelectors = [".topbar", ".hint", ".dock", ".drawer", "#loading"];
        for (const sel of hideSelectors) {
            document.querySelectorAll(sel).forEach((el) => { el.style.display = "none"; });
        }

        const hud = document.createElement("div");
        hud.id = "showcase-hud";
        hud.style.cssText = [
            "position: fixed",
            "top: 52px",
            "left: 44px",
            "z-index: 999",
            "display: flex",
            "flex-direction: column",
            "gap: 10px",
            "pointer-events: none",
            "font-family: 'Microsoft YaHei', 'PingFang SC', 'Segoe UI', system-ui, sans-serif",
        ].join(";");

        const makePill = (id, accent) => {
            const el = document.createElement("div");
            el.id = id;
            el.style.cssText = [
                "display: inline-flex",
                "align-items: center",
                "gap: 10px",
                "padding: 8px 16px 8px 14px",
                "border-radius: 10px",
                "background: rgba(20, 22, 30, 0.54)",
                "backdrop-filter: blur(12px)",
                "border: 1px solid rgba(255, 255, 255, 0.14)",
                `border-left: 3px solid ${accent}`,
                "color: rgba(255, 255, 255, 0.94)",
                "font-size: 20px",
                "font-weight: 500",
                "letter-spacing: 0.04em",
                "line-height: 1.25",
                "box-shadow: 0 6px 20px rgba(0, 0, 0, 0.16)",
                "opacity: 0",
                "transform: translateY(6px)",
                "width: fit-content",
            ].join(";");
            return el;
        };

        hud.appendChild(makePill("hud-action", "#e8c47a"));
        hud.appendChild(makePill("hud-expr", "#e06d7a"));
        document.body.appendChild(hud);

        window.__updateShowcaseHud = (actionInfo, exprInfo) => {
            const aEl = document.getElementById("hud-action");
            const eEl = document.getElementById("hud-expr");
            if (aEl) {
                aEl.innerHTML = `<span style="color:rgba(232,196,122,0.92);font-size:15px;font-weight:600;">动作</span><span>${actionInfo.zh}</span><span style="color:rgba(255,255,255,0.52);font-size:14px;letter-spacing:0.08em;">${actionInfo.en}</span>`;
                aEl.style.opacity = actionInfo.alpha.toFixed(4);
                aEl.style.transform = `translateY(${((1 - actionInfo.alpha) * 6).toFixed(2)}px)`;
            }
            if (eEl) {
                eEl.innerHTML = `<span style="color:rgba(224,109,122,0.95);font-size:15px;font-weight:600;">表情</span><span>${exprInfo.zh}</span><span style="color:rgba(255,255,255,0.52);font-size:14px;letter-spacing:0.08em;">${exprInfo.en}</span>`;
                eEl.style.opacity = exprInfo.alpha.toFixed(4);
                eEl.style.transform = `translateY(${((1 - exprInfo.alpha) * 6).toFixed(2)}px)`;
            }
        };

        api.setManualClock(true);
        api.setClip("Idle_Loop");
        api.setExpression("Default");
        for (let i = 0; i < 20; i++) {
            api.stepFrame(1 / fps, startCam);
        }
    }, { fps: args.fps, startCam });

    const ff = spawn("ffmpeg", [
        "-y",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-r", String(args.fps),
        "-i", "-",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "16",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        args.out,
    ], { stdio: ["pipe", "inherit", "pipe"] });

    let ffErr = "";
    ff.stderr.on("data", (d) => { ffErr += d.toString(); });

    let lastPace = "";
    let lastExpr = "";
    let paceTriggerSec = -10;
    let exprTriggerSec = -10;
    const t0 = Date.now();
    const logEvery = Math.max(60, Math.round(totalFrames / 7));

    for (let f = 0; f < totalFrames; f++) {
        const sec = f / args.fps;
        const norm = sec / args.duration;
        const state = getChoreography(norm, preset);
        const paceChanged = state.pace !== lastPace;
        const exprChanged = state.expr !== lastExpr;
        if (paceChanged) { lastPace = state.pace; paceTriggerSec = sec; }
        if (exprChanged) { lastExpr = state.expr; exprTriggerSec = sec; }

        const pLabel = PACE_LABELS[state.pace] || { zh: state.pace, en: "" };
        const eLabel = EXPR_LABELS[state.expr] || { zh: state.expr, en: "" };
        const actionInfo = { ...pLabel, alpha: badgeAlpha(sec, paceTriggerSec) };
        const exprInfo = { ...eLabel, alpha: badgeAlpha(sec, exprTriggerSec) };

        await page.evaluate(({ dt, state, paceChanged, exprChanged, actionInfo, exprInfo }) => {
            const api = window.animePilotViewer || window.sandronePilot;
            if (paceChanged) api.setClip(state.pace);
            if (exprChanged) api.setExpression(state.expr);
            window.__updateShowcaseHud(actionInfo, exprInfo);
            api.stepFrame(dt, state.cam);
        }, { dt: 1 / args.fps, state, paceChanged, exprChanged, actionInfo, exprInfo });

        const buf = await page.screenshot({ type: "jpeg", quality: 95 });
        if (!ff.stdin.write(buf)) {
            await new Promise((r) => ff.stdin.once("drain", r));
        }

        if ((f + 1) % logEvery === 0 || f === totalFrames - 1) {
            const pct = (((f + 1) / totalFrames) * 100).toFixed(1);
            const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
            console.log(`Captured ${f + 1}/${totalFrames} (${pct}%) in ${elapsedSec}s [sec=${sec.toFixed(1)}s, pace=${state.pace}, expr=${state.expr}]`);
        }
    }

    ff.stdin.end();
    await new Promise((resolve, reject) => {
        ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-800)}`))));
    });
    await browser.close();

    // Extract 6-frame storyboard QA strip automatically
    const sampleFracs = [0.022, 0.214, 0.277, 0.420, 0.723, 0.814];
    const selectExpr = sampleFracs.map((p) => `eq(n,${Math.min(totalFrames - 1, Math.round(p * totalFrames))})`).join("+");
    execFileSync("ffmpeg", [
        "-y", "-i", args.out,
        "-vf", `select='${selectExpr}',scale=${preset.thumbW}:${preset.thumbH},tile=${preset.tile}`,
        "-frames:v", "1",
        args.qaStrip,
    ], { stdio: "pipe" });

    const sizeMB = (fs.statSync(args.out).size / (1024 * 1024)).toFixed(2);
    console.log(`Done! Saved ${args.out} (${sizeMB} MB, ${args.duration}s @ ${args.fps}fps, ${preset.width}x${preset.height})`);
    console.log(`QA Strip: ${args.qaStrip}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
