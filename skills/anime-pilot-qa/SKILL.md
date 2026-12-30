---
name: anime-pilot-qa
description: 适用于 Anime Pilot 的冷启动、WebGL、同机位对比和不限帧性能验收。对 Anime Pilot 互动网页执行实际浏览器测试、动作回归、360 度穿模检查、抓握与床面测量、版本对比。仅检查时不构建或替换发布版本。
---

# 动作验收

## 环境与性能回归

先读[对比验收](references/performance.md)。针对 PilotRooms 结构可运行 scripts/check_comparison.py。着色器编译失败、场景缺失或 WebGL 报错时，废弃同构建的加载与性能数据。


在本技能目录运行 python -X utf8 scripts/audit.py --root "<audit-directory>" 读取 V42 格式 留存的两份审计数据。可用 --root 指定另一组包含 v编号/audit.json 的目录，--versions 指定编号。仅支持 V42 的七字段记录。历史数据不能说明当前网页已复测。

实际测试时按以下流程执行。

1. 查 <project> 下 stage42/check.mjs、probe.js、report.py、live.mjs 及 series39/click.mjs。复制适用脚本到新候选测试目录，改正脚本内版本、输出、测试地址、模块变量及材质网格名。原脚本会覆盖图片和报告，不在历史目录直接重跑。核对 Puppeteer 拦截的是候选文件，再对无拦截入口复查。
2. 同一角色、动作序列、步长、角度测试基线与候选。分别检查实际点击和确定性步进，记录报错与最终状态。V42 参考序列为坐下、脱鞋、穿鞋、站起、睡觉、唤醒。另测用户指定动作，不能从该序列推断全部步态。
3. V42 对手与前裙逐帧测相交，对床中央 1.6 米按 5 mm 间隔的中心线测高，低于床面超过 3 mm 计入。其他配对每 6 帧及各段末帧抽查。记录相交帧数、对次、最大深度、满握误差和耗时，区分缺数据与零值。检查初始状态和中间过渡。
4. 关键时刻每 30° 环绕，核对图像非空和同帧对应，抽看异常视角。诊断视图隐藏遮挡物后另测完整卧室。注明逐帧、抽样、可见缺陷、内部交叠和检测盲区。失败时给出最早与最严重的帧，交回对应专项。

## 可复用运行时

使用 [网格检测与环视相机](runtime-templates/contact.mjs) 测量当前几何。留存审计脚本单独读取历史数据。 参见[组合与测试](../anime-pilot-control/references/runtime.md)。

## V72 通用渲染模板

使用 [采样模块](runtime-templates/benchmark.mjs) 测相同机位，记录 readback 模式、P95 与完整反射周期。控制台报错、空白帧或场景缺失时废弃本轮数据。示例测试方法见 [接入指南](../anime-pilot-control/references/render.md)。
