---
name: anime-pilot-character-viewer
description: >-
  End-to-end production pipeline to convert ANY humanoid 3D character model (.blend, .pmx, .fbx, .glb, .vrm) into an interactive WebGL showcase viewer powered by the authentic `andrewtdiz/anime-pilot` runtime.
  Features phase-locked world-space IK locomotion retargeting (9 baked gaits: Idle, Stroll, Walk, Trot, Jog, Run, Sprint, Jump, Look) with 0.45s cubic smoothstep cross-fades and smooth exponential expression morphing; the 487-line `Springs` collision physics engine (thigh/calf capsules for skirts & coat-tails, multi-mesh torso Relief depth map + live dynamic shoulder/clavicle/upper-arm/bust capsules for front hair locks to eliminate hair-through-body clipping); `NoToneMapping` HoyoToon × Anime-Pilot cel-shading with official Lightmaps, Matcap metallic gleam, UV0/UV1 double-sided linings, BackSide ink outlines, and PCFShadowMap ground shadows; plus the 28mm seamless horizon-fog stage and deterministic `setManualClock`/`stepFrame` hook for its companion skill `anime-pilot-showcase-video`.
  Use whenever the user provides a 3D character model (.blend, .pmx, .fbx, .glb, .vrm) and asks to build an interactive anime-pilot web viewer, animate it with IK gaits and cloth/hair collision physics, or prepare it for showcase video export.
---

# Anime-Pilot Character Web Viewer (`anime-pilot-character-viewer`)

Turn **any** rigged humanoid 3D character model (`.blend`, `.pmx`, `.fbx`, `.glb`, `.vrm`) into a live, interactive WebGL showcase page replicating the visual quality, IK locomotion, and cloth/hair collision physics of `andrewtdiz/anime-pilot`.

> **Companion Video Skill**: This skill is directly paired with **`anime-pilot-showcase-video`** (`C:\Users\pang\.gemini\config\skills\anime-pilot-showcase-video\SKILL.md`). Every viewer built with this skill exposes the deterministic `window.sandronePilot` / `window.animePilotViewer` stepping API (`setManualClock`, `stepFrame`, `setClip`, `setExpression`) so `anime-pilot-showcase-video` can immediately export a zero-drop 9:16 1080p 60fps H.264 showcase MP4 with fade-in/fade-out action & expression badges.

---

## Reference Templates & Local Toolchain

- **Reference Working Implementation** (Sandrone original `.blend` adaptation):
  `D:\BaiduNetdiskDownload\AIGC\3dgs-studio\outputs\20261228\sandrone_anime_pilot_original\`
  - Core modules to copy & adapt per character:
    - `src/player/springs.ts` — Authentic 487-line `anime-pilot` collision physics engine (upgraded with `explicitChains`, multi-mesh `Relief`, and live dynamic `avoid` upper-body capsule collider `dodge()`).
    - `src/retarget.ts` — World-space delta-quaternion IK retargeter with **phase-locked locomotion cross-fade** (`0.45s` cubic smoothstep) and **smooth exponential expression morphing** + natural auto-blink.
    - `src/toon_original.ts` — `NoToneMapping` HoyoToon × Anime-Pilot cel-shader (`Lightmap` R/G/B, `Matcap` metallic reflection, `UV0/UV1` inner lining, `#include <packing>` + `getShadowMask()` real-time shadows, `BackSide` ink outline).
    - `src/world/light.ts` — Key light direction matching `anime-pilot`.
    - `public/anime_pilot_gaits.json` — Pre-baked 30fps world-space delta quaternions & pelvis displacements for all 9 `anime-pilot` IK gaits (`Idle_Loop`, `Stroll_Loop`, `Walk_Loop`, `Trot_Loop`, `Jog_Loop`, `Run_Loop`, `Sprint_Loop`, `Jump_Loop`, `Idle_Look`).
- **Upstream `anime-pilot` Repo**: `D:\BaiduNetdiskDownload\AIGC\3dgs-studio\repos\anime-pilot\`
- **Shared Node Dependencies** (`three`, `esbuild`, `puppeteer-core`): `D:\BaiduNetdiskDownload\AIGC\3dgs-studio\outputs\20261228\sandrone_anime_pilot_glb\node_modules\`
- **Blender CLI** (for `.blend` / `.pmx` / `.fbx` cleanup & GLB export): `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`
- **Local Chrome Binary**: `C:\Program Files\Google\Chrome\Application\chrome.exe`

> **Output Organization Rule**: Always place each new character project inside the daily date folder `D:\BaiduNetdiskDownload\AIGC\3dgs-studio\outputs\YYYYMMDD\<character>_anime_pilot\`, and save 3-view comparison overlays + quantitative metrics under `comparison_report/`.

---

## End-to-End Production Workflow

### Step 1: Inspect Source Model & Export Clean `.glb` + Maps
1. **Inspect bone hierarchy, meshes, shape keys, and textures**:
   - If the input is `.blend`, `.pmx`, or `.fbx`, inspect via Blender CLI and export a clean single `.glb` into `public/<character>.glb`.
   - If the input is already `.glb` or `.vrm`, inspect its JSON chunk (meshes, materials, nodes, morph targets) directly with Node.js.
2. **Mandatory Cleanup Checklist (when exporting from `.blend`/`.pmx`)**:
   - Apply active SFW visibility/mask modifiers and remove hidden body-under-cloth skin geometry that pokes through tight sleeves/bodices.
   - If eyes use multi-layer packed/alpha textures (common in Genshin/Hoyo/MMD rigs), pre-composite all eye layers (base sclera, iris, shadow, highlight) into a crisp opaque eye texture so WebGL depth-sorting never clips the iris.
   - If heels/feet rely on rig constraints (e.g., Auto-Rig Pro / MMD IK), bake visual transforms so feet sit completely flat on `Y = 0` before clearing constraints.
   - Extract any official `Body_Lightmap`, `Hair_Lightmap`, and `Matcap` textures into `public/maps/` for authentic metallic/hair specular highlights.
   - Render orthographic `front`, `side`, `back` reference images from the original source model (into `reference/`) for quantitative post-run comparison.

### Step 2: Map Skeleton Bones & Expressions (`src/retarget.ts`)
1. Copy `src/retarget.ts` and `public/anime_pilot_gaits.json` from the reference implementation.
2. Remember **Three.js `GLTFLoader` dot-stripping**: dots `.` in Blender bone names are stripped (`root.x` -> `rootx`, `thigh_twist.l` -> `thigh_twistl`). Always inspect sanitized names in the exported `.glb`.
3. Update `BONE_MAP` in `src/retarget.ts` to map the 22 core humanoid bones (`pelvis`, `spine_01..03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`) to the target character's rig (supports ARP/Genshin, VRM/Humanoid, Mixamo, MMD/PMX).
4. Map the character's facial morph targets (shape keys) into `updateExpressions()` (`Default`, `Smile`, `Happy`, `Doya`, `Neko`, `Jito`, plus `autoBlink`). Keep the exponential smoothing (`1 - Math.exp(-11 * dt)`) so expressions transition smoothly without popping.
5. Keep **phase-locked locomotion cross-fade** (`LOCO_CLIPS` + `blendDur = 0.45` + cubic smoothstep) intact so transitions across `Stroll -> Walk -> Trot -> Jog -> Run -> Sprint` never snap footfalls.

### Step 3: Wire `Springs` Cloth & Hair Collision Physics (`src/<character>_springs.ts`)
1. Copy `src/player/springs.ts` unchanged (contains `explicitChains`, multi-mesh `Relief`, and live capsule `dodge()`).
2. Group the target character's secondary chains by uniform bone length:
   - **Skirt ring** (`inside: legs`, `open: true`, `clear: 0.032`): attach thigh & calf collision capsules (`thigh_l -> calf_l`, `thigh_r -> calf_r`, `calf_l -> foot_l`, `calf_r -> foot_r`).
   - **Long coat-tails / capes** (`inside: legs`, separate `Swing` with softer `stiff: 14, loose: 8` if bone count differs from the skirt ring).
   - **Front chest-draping hair locks** (CRITICAL for zero hair-through-body clipping):
     - Build `bodyMeshes` from all torso/skin/bodice meshes (excluding hair, face, pupil, outline) and pass to `lies: { on: bodyMeshes, ... }`.
     - Pass live dynamic `avoid` upper-body capsules (`shoulder_l -> upperarm_l`, `shoulder_r -> upperarm_r`, `upperarm_l -> forearm_l`, `upperarm_r -> forearm_r`, `chest -> neck`, `chest -> breast_l/r`) so head yaw and arm swings NEVER push front braids through bare shoulders, collarbones, or chest.
   - **Back hair / ribbons / bows**: configure gentle `air`, `inertia`, and `limit` (use `guide` if long back hair hangs over a collar).

### Step 4: Configure `NoToneMapping` Cel-Shading & 28mm Stage (`src/toon_original.ts`, `src/main.ts`, `public/index.html`)
1. Classify each mesh role (`pupil`, `face`, `skin`, `socks`, `hair`, `outfit`) in `classifyRole()` inside `src/main.ts`.
2. Preserve these core `anime-pilot` visual pillars:
   - `renderer.toneMapping = THREE.NoToneMapping`, `renderer.outputColorSpace = THREE.SRGBColorSpace`.
   - `THREE.PCFShadowMap` real-time ground shadows (`#include <packing>` before `#include <shadowmap_pars_fragment>` and `UniformsUtils.clone(THREE.UniformsLib.lights)` on every `ShaderMaterial`).
   - 28mm vertical-FOV portrait camera (`PerspectiveCamera(28, ...)`), `0xc6c9d0` background + `Fog(0xc6c9d0, 6, 26)` seamless horizon floor.
   - Minimal bottom pace dock (`A-Pose`, `Idle`, `Stroll`, `Walk`, `Trot`, `Jog`, `Run`, `Sprint`, `Jump`), collapsible top-left `控制面板` drawer + `下载 GLB`, and `← / →` keyboard pace switching.
3. **Mandatory Handoff Contract for `anime-pilot-showcase-video`**:
   Expose `window.animePilotViewer` (and alias `window.sandronePilot` for backward compatibility) with:
   - `setManualClock(on: boolean)`
   - `stepFrame(dt: number, cam?: { turn: number; up: number; far: number; lookY: number })`
   - `setClip(clip: string)` / `setPaceIndex(idx: number)`
   - `setExpression(expr: ExpressionMode)`
   - `getStats()`

### Step 5: Build, Studio QA, Quantitative Comparison & Live Browser Verification
1. Bundle with `node build_viewer.mjs` (esbuild -> `public/viewer.js`).
2. Run `node shoot_studio.mjs` to capture orthographic `front`/`side`/`back`/`face`, `threequarter`, `walk_side`, and `run_34`, plus 3-view `compare.py overlay` reports in `comparison_report/`.
3. **Inspect all rendered shots at `high` resolution** (`turnaround_sheet.png`, `face_closeup.png`, `walk_side.png`, `run_34.png`, overlays). Verify:
   - Zero leg-through-skirt clipping during `Walk`/`Run`.
   - Zero hair-through-shoulder/collarbone/chest clipping during `Walk`/`Run` and head turns.
   - Vibrant non-muddy cel-shading, clean gold/metallic Matcap gleam, flat grounded feet.
4. Start the local server (`node serve_viewer.mjs <PORT>`, `Cache-Control: no-store`, `IsDaemon: true`, `BypassSandbox: true`) and run a live `browser` subagent QA pass (`0` console/page errors, pace switching, close-up expression & shoulder-hair check).

---

## Next Step: Export Showcase Video

Once the live viewer passes visual QA, invoke the companion skill **`anime-pilot-showcase-video`** (`C:\Users\pang\.gemini\config\skills\anime-pilot-showcase-video\SKILL.md`) pointing at the running viewer URL (`http://127.0.0.1:<PORT>/`) to export a 9:16 1080p 60fps (or 16:9 / 4:5 / 1:1) showcase MP4 with smooth fade-in/fade-out action and expression badges.
