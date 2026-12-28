# Changelog

All notable changes to `anime-pilot-character-skills` will be documented in this file.

## [v1.0.0] - 2026-12-28

### Added
- **`anime-pilot-character-viewer` Skill**:
  - Model-agnostic pipeline supporting `.blend`, `.pmx`, `.fbx`, `.glb`, and `.vrm` humanoid characters with free model-subject swapping.
  - World-space IK gait retargeter (`retarget.ts`) supporting 9 `anime-pilot` gaits (`Idle`, `Stroll`, `Walk`, `Trot`, `Jog`, `Run`, `Sprint`, `Jump`, `Look`) with phase-locked locomotion transitions, `0.45s` cubic smoothstep cross-fades, and smooth exponential expression morphing + natural auto-blink.
  - Extended `anime-pilot` `Springs` physics (`player/springs.ts`) with `explicitChains`, multi-mesh chest `Relief` depth map, thigh/calf skirt collision capsules, and live dynamic upper-body `avoid` / `dodge()` capsules preventing front hair locks from clipping through shoulders, collarbones, and bust.
  - `NoToneMapping` HoyoToon × Anime-Pilot cel-shader (`toon_original.ts`) with Lightmap, Matcap metallic gleam, UV0/UV1 double-sided linings, `BackSide` ink outlines, and `PCFShadowMap` ground shadows.
  - Deterministic `window.animePilotViewer` (`setManualClock` / `stepFrame`) handoff contract for video export.
- **`anime-pilot-showcase-video` Skill**:
  - Generalized deterministic frame-by-frame CLI (`record_anime_pilot_video.mjs`) piping WebGL frames directly into FFmpeg (`libx264`, `crf=16`, `yuv420p`, `+faststart`).
  - Presets for `9:16` (`1080×1920`, default mobile vertical), `16:9` (`1920×1080`), `4:5` (`1440×1800`), and `1:1` (`1080×1080`) at `60fps` or `30fps`.
  - Automatic web-UI hiding, minimalist top-left fade-in / hold / fade-out Chinese+English badges for every action and expression transition, 7-act cinematic choreography, and mandatory 6-frame storyboard QA strip extraction.
- MIT License (`LICENSE`) and full upstream source attributions (`THIRD_PARTY_NOTICES.md`).
