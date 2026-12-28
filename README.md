# Anime-Pilot Character Skills

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

一套面向任意 3D 人形角色模型的 **AI Agent 双联动 Skills 工程**：支持**根据你选择的任意 3D 模型自由切换角色主体**（`.blend` / `.pmx` / `.fbx` / `.glb` / `.vrm`），自动将其接入 [`andrewtdiz/anime-pilot`](https://github.com/andrewtdiz/anime-pilot) 原生 IK 步态与布料/发丝碰撞物理引擎，生成实时 WebGL 交互展示页，并一键导出 9:16 竖屏 / 16:9 横屏 **1080p 60fps 零掉帧展示视频**。

> **核心特色：模型主体自由热切换（Model-Agnostic Swappable Pipeline）**
> 本套 Skills 不绑定任何单一固定角色。只要提供任意带人形骨架的角色模型（Blender `.blend`、MMD `.pmx`、Unity/Mixamo `.fbx`、通用 `.glb` 或 `.vrm`），即可通过世界空间静息基重定向（`retarget.ts`）与动态胶囊体物理绑定（`springs.ts`），快速替换角色主体并复现同等品质的步态、表情、卡通渲染与 60fps 视频导出。

---

## 双 Skill 联动架构

| Skill | 目录 | 职责 |
| --- | --- | --- |
| **`anime-pilot-character-viewer`** | [`skills/anime-pilot-character-viewer/`](./skills/anime-pilot-character-viewer/SKILL.md) | **角色交互网页构建**：自动清理并导出任意人形角色 `.glb`、提取 Lightmap/Matcap 贴图、完成 22 骨世界空间 IK 步态重定向（9 套步态 + 相位同步 + `0.45s` 三次缓动混合 + 表情指数插值）、挂载双腿裙摆碰撞与上身锁骨/肩部发丝实时胶囊体防穿模、搭建 28mm 无缝雾效舞台并暴露确定性逐帧接口。 |
| **`anime-pilot-showcase-video`** | [`skills/anime-pilot-showcase-video/`](./skills/anime-pilot-showcase-video/SKILL.md) | **60fps 高清视频导出（与前者联动）**：通过 Puppeteer + `setManualClock`/`stepFrame` 逐帧锁步驱动网页直通 FFmpeg 编码（默认 **9:16 手机竖屏 `1080×1920`、`60fps`、56 秒、H.264 `crf=16`**，亦支持 `16:9` / `4:5` / `1:1`），自动隐藏原网页按钮，并在每次切换动作与表情时在左上角以极简小字淡入淡出标识，同时输出 6 帧抽帧核验图。 |

```mermaid
flowchart LR
    A["任意 3D 人形角色模型<br/>(.blend / .pmx / .fbx / .glb / .vrm)"] --> B["Skill 1: anime-pilot-character-viewer"]
    B --> C["实时 WebGL 交互展示页<br/>(IK 步态 + Springs 碰撞物理 + NoToneMapping 卡通渲染)"]
    C -- "window.animePilotViewer<br/>setManualClock / stepFrame" --> D["Skill 2: anime-pilot-showcase-video"]
    D --> E["9:16 / 16:9 1080p 60fps MP4<br/>(左上角淡入淡出动作与表情标识 + 6 帧 QA 核验图)"]
```

---

## 核心技术亮点

1. **自由切换模型主体（Model-Agnostic）**
   - 通过 `BONE_MAP` 22 根标准人形骨干映射 + 世界空间静息基重定向（`A_t = D_s · R_t`），自动兼容 Auto-Rig Pro、Genshin/Hoyo、MMD/PMX、Mixamo、VRM 等不同骨骼命名与初始 A/T-Pose 差异。
   - 自动按角色实际骨盆高度缩放步幅接地（`pelvisScale`），避免换模型后悬空或陷地。
2. **流畅的动作与表情过渡**
   - 9 套 `anime-pilot` 原生 IK 步态（`Idle` / `Stroll` / `Walk` / `Trot` / `Jog` / `Run` / `Sprint` / `Jump` / `Look`）。
   - 行走/慢跑/奔跑/冲刺切换时自动**同步左右脚相位**并采用 **`0.45s` Cubic Smoothstep** 混合；面部形态键采用指数平滑插值 + 自然眨眼。
3. **双重防穿模布料与发丝物理**
   - 直接基于 `anime-pilot` 原生 `Springs` 碰撞解算器扩展：
     - **裙摆 / 燕尾**：挂载左右大腿与小腿胶囊体（`inside: legs`），奔跑时大腿真实顶开裙摆不穿模。
     - **胸前长发**：支持多网格合并 `Relief` 胸腔深度图 + 新增 **`avoid` / `dodge()` 实时动态上身胶囊体碰撞**（覆盖锁骨/肩关节、上臂、胸骨与胸甲，带前向滑移偏置），彻底解决转头或摆臂时长发穿过裸露肩部/锁骨的问题。
4. **二次元色彩管线与 60fps 无损感导出**
   - 对齐 `anime-pilot` `NoToneMapping` + `SRGBColorSpace` + `PCFShadowMap` 实时地面投影 + 官方 Lightmap / Matcap 金属高光 + `BackSide` 墨线描边。
   - 逐帧确定性步进录制（`dt = 1/60`）直通 FFmpeg，杜绝录屏卡顿与掉帧。

---

## 目录结构

```text
anime-pilot-character-skills/
├── LICENSE                                         # MIT 开源协议
├── README.md                                       # 项目说明（中英双语）
├── THIRD_PARTY_NOTICES.md                          # 引用的第三方开源项目与源码清单
├── CHANGELOG.md                                    # 版本更新日志（Git 持续维护）
└── skills/
    ├── anime-pilot-character-viewer/
    │   ├── SKILL.md                                # Skill 1 主文档
    │   └── runtime-templates/                      # 可复用 TypeScript 运行时模板
    │       ├── player/springs.ts                   # 扩展版 anime-pilot Springs 物理引擎
    │       ├── world/light.ts                      # anime-pilot 光照基准
    │       ├── retarget.ts                         # 通用世界空间 IK 重定向器
    │       └── toon_original.ts                    # NoToneMapping 卡通着色器
    └── anime-pilot-showcase-video/
        ├── SKILL.md                                # Skill 2 主文档
        └── scripts/
            └── record_anime_pilot_video.mjs        # 通用 60fps 竖屏/横屏视频导出 CLI
```

---

## 引用与致谢（Third-Party Source Attributions）

本项目严格遵循开源许可，清晰标注所有引用的上游项目与源码来源（完整版权与许可声明见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)）：

- **[`andrewtdiz/anime-pilot`](https://github.com/andrewtdiz/anime-pilot)** — **MIT License** (Copyright © 2026 Andrew DiZenzo)
  - 本项目的 IK 步态烘焙管线、28mm 无缝地平线雾效舞台设计、`NoToneMapping` 卡通色彩思路、`world/light.ts` 以及核心布料/发丝物理引擎 `src/player/springs.ts` 均直接参考并基于 `anime-pilot` 进行二次适配与扩展（新增 `explicitChains`、多网格 `Relief` 与实时动态胶囊体 `avoid`/`dodge()`）。
- **[Three.js](https://github.com/mrdoob/three.js)** — **MIT License**：WebGL 渲染引擎、`GLTFLoader`、`ShaderMaterial` 与 `PCFShadowMap`。
- **[Puppeteer](https://github.com/puppeteer/puppeteer)** — **Apache-2.0 License**：无头浏览器确定性逐帧捕获驱动。
- **[FFmpeg](https://ffmpeg.org/)** — **LGPL / GPL**（外部命令行调用，不随本仓库分发二进制）：H.264 MP4 编码与 6 帧 QA 抽帧。
- **[esbuild](https://github.com/evanw/esbuild)** — **MIT License**：TypeScript / WebGL 运行时快速打包。
- **[Blender](https://www.blender.org/)** — **GPL**（外部命令行调用，不随本仓库分发二进制）：`.blend` / `.pmx` / `.fbx` 预处理与 `.glb` 导出。

> **资产合规说明**：本仓库仅包含开源 Skills 文档、脚本与运行时模板，**不包含任何第三方受版权保护的角色 3D 模型或游戏贴图资产**；用户在使用本 Skills 时请确保对所导入的角色模型拥有合法使用权。

---

## 开源协议与版本维护

- 本项目采用 **[MIT License](./LICENSE)** 开源。
- 采用 Git 进行长期版本管理（见 [`CHANGELOG.md`](./CHANGELOG.md)），后续将持续更新：自动骨架识别预设（VRM / Mixamo / MMD 一键适配）、更多表情与运镜模板、以及多角色同屏对比模式。
