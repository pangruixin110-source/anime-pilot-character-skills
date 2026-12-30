# Anime Pilot Skills · v1.4.0

用一个总控管理七个专项技能，支持从人形角色展示、互动房间到动作验收和版本交付。已有项目可直接指定单项技能。保留 v1.0.0 的角色展示和视频录制入口。

仓库提供 Codex 技能、四个 TypeScript 模板、录制工具和只读检查脚本。角色、场景、贴图、动作库、PilotRooms 游戏工程、浏览器测试驱动和私人测试数据均需项目自行提供。新增 V42 派生的 ES 模块，可分别接入动作状态机、双骨 IK、衣物与床面接触、被子和 BVH 检测。

## 直接试用 V72 渲染模块

[下载独立模板](https://github.com/pangruixin110-source/anime-pilot-character-skills/releases/download/v1.4.0/anime-pilot-runtime-v1.4.0.zip) · [接入自己的模型与场景](skills/anime-pilot-control/references/render.md) · [双场景示例](skills/anime-pilot-control/examples/demo.mjs)

压缩包含 pilot 目录。解压后在其父目录安装依赖并启动本地服务。也可以在仓库根目录运行以下命令，从源码直接导出并试用。

~~~sh
npm ci --ignore-scripts
python -X utf8 skills/anime-pilot-control/scripts/export_runtime.py pilot
python -m http.server 8080 --bind 127.0.0.1
~~~

访问 [演示页面](http://127.0.0.1:8080/pilot/index.html)。示例使用程序化庭院、展厅和两种简化角色，不需要游戏资产。导出到已有项目请使用新目录，示例 import map 要按 node_modules 位置调整。游戏版本 V72 与技能版本 v1.4.0 独立编号。

测试使用 Node 22+ 执行 npm test。浏览器回归可在导出 pilot 后，安装 puppeteer-core 并将 CHROME 环境变量设为 Chrome 可执行文件路径，再运行 node tests/browser.mjs。驱动仅监听本机，结果写入当前目录的 scene-0、scene-1 前缀文件。测试用同步像素回读检查渲染路径，两组演示的性能不能代表生产项目。

## V72 环境优化与性能验收

从[互动房间](skills/anime-pilot-interactive-rooms/references/environment.md)开始，按[测试说明](skills/anime-pilot-qa/references/performance.md)检查画面和性能。技能包版本与游戏版本分别管理。只读检查器使用 Python 3 和 Pillow，读取已有 PilotRooms 比较数据。浏览器驱动和美术资产由使用方提供。

## 在新项目中直接使用运行时

[接入指南和参数表](skills/anime-pilot-control/references/runtime.md) · [组合示例](skills/anime-pilot-control/examples/interaction.mjs) · [可运行测试](tests/runtime.test.mjs)

在本仓库执行以下命令，替换目标项目路径。仅使用模板时无需安装 Codex 技能。

~~~sh
npm ci --ignore-scripts
npm test
python -X utf8 skills/anime-pilot-control/scripts/export_runtime.py ../my-project/src/pilot
cd ../my-project
npm install three@0.174.0 three-mesh-bvh@0.9.2
~~~

需要为每个模型提供骨骼、衣片固定点、握持目标和姿态，为场景指定家具锚点及接触范围。宿主负责场景加载、基础动画、美术资产和 UI。运行时不是完整游戏。

## 安装

使用 Python 3.10+，在终端运行以下命令。也可从 [v1.4.0 发布页](https://github.com/pangruixin110-source/anime-pilot-character-skills/releases/tag/v1.4.0) 下载源码压缩包，解压后从第三条开始。

~~~
git clone --branch v1.4.0 https://github.com/pangruixin110-source/anime-pilot-character-skills.git
cd anime-pilot-character-skills
python -X utf8 tools/install.py --check
python -X utf8 tools/install.py
~~~

默认目标为 CODEX_HOME 下的 skills，未设置时为 ~/.codex/skills。可追加 --home "<Codex 根目录>" 指定其他环境。遇到同名目录会停止。确认需要升级后使用 python -X utf8 tools/install.py --upgrade，原目录保存在安装器输出的 pilot-backup-* 路径中，其他技能保留。新会话中检查下方技能名是否可用。首次试用可先执行 python -X utf8 tools/test_install.py，在隔离目录验证安装、冲突保护及升级备份。

## 用第一个项目试跑

在目标项目打开 Codex，直接发送下面的提示。按需替换路径、动作和测量标准。

> $anime-pilot-control 先只读检查当前项目的角色、房间、入口和测试条件，列出缺失资源及适用技能。不要修改模型或网页。

> $anime-pilot-control 从当前稳定版派生新候选，优化坐下与起身的床沿接触。保留自由镜头和旧版本。实测动作并按相同机位比较，报告未覆盖的区域。

> $anime-pilot-qa 只复查我指定的两个版本，分别报告逐帧几何结果与可见缺陷。

| 类别 | 技能 | 负责范围 |
|---|---|---|
| 总控 | [anime-pilot-control](skills/anime-pilot-control/SKILL.md) | 选择模块、建立基线、安排复测 |
| viewer | [anime-pilot-character-viewer](skills/anime-pilot-character-viewer/SKILL.md) | 导出、骨骼映射、材质与角色网页 |
| room | [anime-pilot-interactive-rooms](skills/anime-pilot-interactive-rooms/SKILL.md) | 家具、镜头、门与导航 |
| action | [anime-pilot-action-ik](skills/anime-pilot-action-ik/SKILL.md) | 动作状态、IK、抓握与坐卧 |
| cloth | [anime-pilot-cloth-contact](skills/anime-pilot-cloth-contact/SKILL.md) | 衣物、被子与家具接触 |
| qa | [anime-pilot-qa](skills/anime-pilot-qa/SKILL.md) | 几何检查、环视复核与回归 |
| video | [anime-pilot-showcase-video](skills/anime-pilot-showcase-video/SKILL.md) | 兼容网页的逐帧录制与检查图 |
| release | [anime-pilot-release](skills/anime-pilot-release/SKILL.md) | 打包、交付、备份和回退 |

## 迁移到其他项目

1. 告知总控项目根目录、实际入口、稳定版本、允许修改的文件和可用资产。明确单位、朝向、骨骼名、动作时钟及碰撞网格。按项目重测床面和家具尺寸。
2. 从 [运行时模板](skills/anime-pilot-character-viewer/runtime-templates) 复制需要的模块到项目源码，安装 three 和构建工具。按模型配置骨骼与材质，准备兼容的步态数据。Blender 按需安装。不要把历史 stage 文件名当作新项目必备条件。
3. 从本仓库根目录运行下列只读工具。第一条检查注册表并输出建议顺序。目录结构不符合 PilotRooms 时可能显示 default missing，此时在目标工程适配入口。第二条用于已有 V42 格式数据，目录中应存在 v41/audit.json 和 v42/audit.json，版本号可换。第三条只适用于 [PilotRooms 示例布局](skills/anime-pilot-interactive-rooms/references/pilotrooms.md)。

~~~
python -X utf8 skills/anime-pilot-control/scripts/control.py --project "<项目根目录>" action cloth qa release
python -X utf8 skills/anime-pilot-qa/scripts/audit.py --root "<审计根目录>" --versions 41 42
python -X utf8 skills/anime-pilot-interactive-rooms/scripts/check_rooms.py --root "<项目根目录>"
~~~

审计 JSON 的顶层是动作段映射，每段从第 0 帧连续记录七项数组。依次为帧号、状态、碰撞字典、脱鞋进度、两手的 [握持权重, 误差米]、坐姿进度、是否完整抽样。碰撞字典有 contacts，按网格记录 [顶点数, 穿透数, 近接数, 最大穿深毫米, 累计穿深毫米, 峰值位置]。仅在相交时写 hands-front。旧报告只用于复算，修改代码后请在目标项目重新执行浏览器测试。

录制视频时安装 Node.js、Chrome 或 Chromium、提供 libx264 的 FFmpeg。在执行录制的工作目录安装 puppeteer-core，或设置 PUPPETEER_PATH 为模块入口的绝对路径。通过 CHROME_PATH 指定浏览器。页面需要手动时钟等接口，参数见视频技能。

## 版本管理与回退

发布使用语义化版本和 Git 标签。项目内的 V42 等编号独立于技能版本。团队可在项目文档中记录版本标签、提交号、资产哈希及验收报告。升级前查看 [变更记录](CHANGELOG.md)，保存本地修改。回退时先移出本次安装的同名目录，再从对应 pilot-backup-* 恢复原目录。首次安装没有备份，可移出本次新增目录。不要覆盖无关技能。

维护者新增技能时同步 [注册表](skills/anime-pilot-control/registry.json)、总控路由表和本页。运行安装测试、脚本检查及受影响功能的实际测试，再更新变更记录、提交并创建带注释的版本标签。已发布标签保持不变。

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


采用 [MIT License](LICENSE)。上游许可与改编说明见 [第三方声明](THIRD_PARTY_NOTICES.md)。
