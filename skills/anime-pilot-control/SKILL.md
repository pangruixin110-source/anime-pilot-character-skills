---
name: anime-pilot-control
description: 适用于 Anime Pilot 的环境升级、首屏性能与版本验收。Anime Pilot 总控。用于 Modern House XR、PilotRooms 或其他 Anime Pilot 项目的跨模块开发、从上一版继续、技能清单和任务分配。单项动作、碰撞、录制、验收或回退可直达对应专项。
---

# Anime Pilot 总控

## 环境和性能任务

- 住宅材质、庭院、灯光、首屏和反射优化走 room → qa，需要新入口或回退时再走 release。只复测两个版本走 qa。先读[环境优化与诊断](../anime-pilot-interactive-rooms/references/environment.md)及[对比验收](../anime-pilot-qa/references/performance.md)。
- 核对用户当前打开的入口、对应构建和指定回退点。已有 V72 工程时检查 stage72/build.py 的实际输入及补丁顺序，保留 atlas.webp、wood.ts 和导入的历史依赖。不要套用旧版构建覆盖新版。V71 → V72 是复测示例。
- 交接时带上基线、候选、GPU、视角、三时段、冷启动、帧率、反射间隔和失效批次。只维护 Skills 时保留项目文件和外部仓库发布状态。


先区分咨询、只读检查、实施和交付。用户点名技能或版本时以其为准。清单和调度由本技能负责，实际工作按专项说明执行。

## 选择技能

在总控目录运行 python -X utf8 scripts/control.py --project "<project>" 查看登记、缺项和本机入口。追加 action cloth 等类别可生成有序清单。分类依照下表，按需读取对应 SKILL.md，合并重复步骤，完成一项后回到本次任务继续执行。脚本只做检查和编排，不能代替浏览器或模型操作。

| 类别 | 负责范围 | 入口 |
|---|---|---|
| viewer | 换模型、骨骼重定向、角色渲染 | [角色展示](../anime-pilot-character-viewer/SKILL.md) |
| room | 房间、家具布局、门、寻路、镜头、网页基础服务 | [互动房间](../anime-pilot-interactive-rooms/SKILL.md) |
| action | 坐起、睡眠、穿鞋、抓取、手脚目标 | [动作 IK](../anime-pilot-action-ik/SKILL.md) |
| cloth | 裙摆、袖口、被子、人体及家具接触 | [衣物碰撞](../anime-pilot-cloth-contact/SKILL.md) |
| qa | 逐帧、360°、对照和性能检查 | [验收](../anime-pilot-qa/SKILL.md) |
| video | 从已验证的角色网页录制展示视频 | [视频](../anime-pilot-showcase-video/SKILL.md) |
| release | 打包、发布、版本切换及回退 | [交付](../anime-pilot-release/SKILL.md) |

## 执行规则

- 核对用户正在看的网址或离线文件。不要根据最大编号判定稳定版。在 PilotRooms 示例中先核对 stage42、preview42 与入口文件，历史 V22 文档仅供定位。保留 V41 等用户指定回退点。
- 记录项目路径、基线、候选、源文件哈希、允许变更范围、目标动作和验收条件。独立运行文件放在项目指定的工具目录下，技能说明与内部辅助脚本留在各自技能中。
- 例如“手穿前裙”先用 qa 定位发生时段，再用 action 调整手部轨迹，仍有衣物形变问题才进入 cloth，最后复测。移动床铺时先 room 实测尺寸，再同步 action 锚点与 cloth 接触面。只查结果直接 qa，回退直接 release。需要交付的改动再进入 release。
- 同一次任务共用一份候选和测试记录。交接时传递变更文件、坐标系、动作时段、尚存问题和实际测试证据。没有进展时保留最佳候选并根据失败帧切换方法。不得把抽样通过描述为全程无穿模。
- 新增模块时在 registry.json 登记唯一类别、技能目录和执行次序，同步本表。运行检查及代表性任务验证。维护技能不主动改游戏、发布仓库或搬迁资产。

## 可复用运行时

[通用运行时接入指南](references/runtime.md) 与 [组合示例](examples/interaction.mjs)。使用 scripts/export_runtime.py 导出到新目录，先确认项目骨骼、姿态与床面锚点。

## V72 通用渲染模板

跨项目复用渲染时先读 [V72 接入指南](references/render.md)，再调用 scripts/export_runtime.py 导出。入口为 render.mjs，保留原有 interaction.mjs。可用庭院、展厅两套程序化场景先验收依赖，再替换真实模型与资源。
