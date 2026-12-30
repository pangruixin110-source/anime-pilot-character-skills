# Changelog

All notable changes to `anime-pilot-character-skills` will be documented in this file.

## [v1.4.0]

- V72 实时渲染模块支持可配置 PBR、HDRI、三时段 GI 与 AO、窗光、卡通角色受光、动态反射、地形、草地、实例树和远景图集。
- 新旧模块可一起导出。提供双场景浏览器示例、帧率采集和释放回归测试。保留已有交互 API 与目标目录保护。
- 不含原游戏模型、贴图、烘焙数据或浏览器依赖。安装与接入见 README。

## [v1.3.0]

- 总控、互动房间、QA、交付增加住宅环境和性能工作流，覆盖 V69 至 V72 的 HDRI、地形、植被、散射、着色器与反射调度。
- 新增只读对比检查器，检查 WebGL、机位、截图、冷启动、两组帧率、反射间隔和构建一致性。

## [v1.2.0] - 2026-12-30

- 提取 V42 交互时序、抓握 IK、衣物与被子约束、局部扫掠、家具接触和网格检测，提供独立 ES 模块与导出命令。
- 新增两组程序化骨架和场景的回归用例、安装后导出检查和 GitHub Actions 运行时测试。
- 模型、姿态、衣物固定点与场景锚点均由项目提供。保留 v1.1.0 的安装和历史审计接口。

## [v1.1.0] - 2026-12-30

- 新增总控和七项注册表，整合互动房间、动作 IK、衣物接触、验收与版本交付。
- 保留原有角色查看与视频技能。录制器改为读取工作目录依赖或环境变量，旧机器需检查 puppeteer-core 和 CHROME_PATH。
- 新增安装冲突保护、升级备份、隔离安装测试、跨项目迁移指南与历史审计复算。
- 不包含运行中的游戏、角色或场景资产。项目版本号和技能发布标签分别管理。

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
