---
name: anime-pilot-showcase-video
description: >-
  Deterministic, zero-drop 60fps 1080p H.264 MP4 showcase video exporter paired with `anime-pilot-character-viewer`.
  Drives any live `anime-pilot-character-viewer` WebGL page frame-by-frame via Puppeteer + `setManualClock`/`stepFrame` (`dt = 1/60`) piped directly into FFmpeg (`libx264`, `crf=16`, `yuv420p`, `+faststart`).
  Supports 9:16 mobile vertical (1080x1920, default), 16:9 landscape (1920x1080), 4:5 (1440x1800), and 1:1 (1080x1080) presets, configurable duration (default 56s, strictly under 60s) and FPS (default 60fps), automatic web-UI hiding, minimalist top-left translucent fade-in/hold/fade-out Chinese+English badges whenever an action or expression switches, 7-act cinematic choreography (Hero Idle -> Face/Expression & Hair-Collision Close-Up -> 360° Walk Orbit -> Phase-Locked Trot/Jog/Run Ramp -> Sprint Physics -> Jump Action -> Hero Finale), and mandatory 6-frame storyboard QA strip extraction.
  Use whenever the user asks to record, export, or render a 9:16 or 16:9 showcase video from an `anime-pilot-character-viewer` character webpage.
---

# Anime-Pilot Showcase Video Exporter (`anime-pilot-showcase-video`)

Export silky-smooth, **zero-drop 60fps 1080p H.264 MP4** showcase videos directly from any live **`anime-pilot-character-viewer`** webpage — without screen-recording stutter, UI clutter, or frame drops.

> **Upstream Companion Skill**: Requires a running interactive viewer built with **`anime-pilot-character-viewer`** (`C:\Users\pang\.gemini\config\skills\anime-pilot-character-viewer\SKILL.md`) exposing `window.animePilotViewer` (or `window.sandronePilot`) with `setManualClock`, `stepFrame`, `setClip`, and `setExpression`. If the user provides a raw 3D model (`.blend` / `.pmx` / `.fbx` / `.glb` / `.vrm`) and asks for a video directly, run `anime-pilot-character-viewer` first to build and verify the live viewer, then run this skill.

---

## Reusable CLI & Local Runtime

- **Generalized Recorder CLI**: [record_anime_pilot_video.mjs](./scripts/record_anime_pilot_video.mjs)
- **Browser Engine**: local Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) via `puppeteer-core` (`D:\BaiduNetdiskDownload\AIGC\3dgs-studio\outputs\20261228\sandrone_anime_pilot_glb\node_modules\puppeteer-core`)
- **Encoder**: system `ffmpeg` (`libx264`, `-preset medium`, `-crf 16`, `-pix_fmt yuv420p`, `-movflags +faststart`)

---

## Presets & CLI Flags

| Flag | Default | Options / Description |
| --- | --- | --- |
| `--url` | `http://127.0.0.1:4177/` | Live `anime-pilot-character-viewer` URL |
| `--out` | `<cwd>/showcase_9x16_1080p_60fps.mp4` | Output `.mp4` path (save inside the character's `YYYYMMDD/<task>/` folder) |
| `--aspect` | `9:16` | `9:16` (`1080×1920`, Douyin/Xiaohongshu/Reels/Shorts), `16:9` (`1920×1080`), `4:5` (`1440×1800`), `1:1` (`1080×1080`) |
| `--fps` | `60` | `60` *(default, silky smooth)* or `30` |
| `--duration` | `56` | Duration in seconds (default `56`, strictly under 60s) |
| `--qa-strip` | `<out_dir>/comparison_report/showcase_<aspect>_qa_strip.png` | Output path for the 6-frame verification strip |

### Example Command
```powershell
node "C:\Users\pang\.gemini\config\skills\anime-pilot-showcase-video\scripts\record_anime_pilot_video.mjs" `
  --url "http://127.0.0.1:4177/" `
  --aspect 9:16 `
  --fps 60 `
  --duration 56 `
  --out "D:\BaiduNetdiskDownload\AIGC\3dgs-studio\outputs\YYYYMMDD\<character>_anime_pilot\<character>_9x16_1080p_60fps.mp4"
```
> Run with `BypassSandbox: true` (needs local Chrome GPU WebGL + localhost connection + writing to `D:\`) and set `NotificationTimeoutSeconds: 420` for 56s @ 60fps (3,360 frames ≈ 3.5–4 minutes).

---

## Built-In 7-Act Choreography & Top-Left Fade HUD

1. **Clean Frame**: Automatically hides all interactive web HUD elements (`.topbar`, `.hint`, `.dock`, `.drawer`, `#loading`).
2. **Minimalist Top-Left Fade Badges**: Whenever an **action (`动作`)** or **expression (`表情`)** changes, a small frosted translucent pill (`rgba(20, 22, 30, 0.54)`, gold accent for action / rose accent for expression, Chinese + subtle English label) smoothly **fades in (`0.40s`) → holds (`2.10s`) → fades out (`0.45s`)** in the top-left safe zone (`top: 52px; left: 44px`). During steady orbits, the badges fade completely to `opacity: 0`.
3. **7-Act Timeline (scaled proportionally to `--duration`, default `56s`)**:
   - **Act 1 (`0% – 13.4%`)**: Hero Reveal (`Idle`, `Default -> Smile`, slow push-in).
   - **Act 2 (`13.4% – 33.9%`)**: Upper-Body / Face & Shoulder Hair-Collision Close-Up (`Walk`, smooth expression cycle `Smile -> Happy -> Doya -> Smile`).
   - **Act 3 (`33.9% – 50.0%`)**: Full 360° `Walk` Orbit (front, side stride, back accessories & coat-tail lining).
   - **Act 4 (`50.0% – 64.3%`)**: Phase-Locked Pace Ramp (`Trot -> Jog -> Run`) sweeping into dynamic 3/4 side profile.
   - **Act 5 (`64.3% – 79.5%`)**: High-Speed `Run -> Sprint` Physics Showcase (skirt & ribbon collision dynamics).
   - **Act 6 (`79.5% – 88.4%`)**: `Jump` Action Moment (`Happy` expression).
   - **Act 7 (`88.4% – 100%`)**: Hero Finale (`Walk -> Idle` + `Smile` hold).
4. **Aspect-Aware Framing**: Automatically adapts camera distance (`far`) per aspect ratio (`9:16` uses tighter vertical portrait framing; `16:9` uses wider full-body framing) so the character fills ~75–80% of the frame height cleanly without cropping limbs or jumps.

---

## Mandatory Post-Export Visual QA

1. After encoding completes, the script automatically invokes `ffmpeg` to extract a **6-frame storyboard QA strip** (`showcase_<aspect>_qa_strip.png`) sampling Act 1 (`Idle`), Act 2 (`Happy` & `Doya` close-ups), Act 3 (`Walk` back view), Act 5 (`Sprint`), and Act 6 (`Jump`).
2. **Always inspect the QA strip via `read_file` (`MediaResolution: "high"`)** before delivering the video to verify:
   - Exact aspect ratio and clean framing (no cropped head, heels, or arms).
   - Top-left badges appear cleanly on action/expression switches and fade out cleanly during steady shots.
   - Zero hair-through-shoulder or leg-through-skirt clipping across `Walk`, `Run`, `Sprint`, and `Jump`.
3. If the user asked to replace an earlier version, delete the superseded `.mp4` and old QA strip so only the verified deliverable remains.
