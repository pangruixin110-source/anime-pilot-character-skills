---
name: anime-pilot-action-ik
description: 处理 Anime Pilot 网页角色动作衔接、手臂 IK 避障、床椅坐起、穿脱鞋、睡眠与抓取。适合手脚目标或姿势异常。布料求解交给 anime-pilot-cloth-contact。
---

# 动作与 IK

1. 检查实际导入的入口、骨架名、角色朝向和动作时钟。PilotRooms 的 V42 参考 pilot42.ts 中 motion、applyPose、grab、updateShoes、bedTick 和 updateSleepUI。先查调用点，旧构建脚本可能从更早源码生成。
2. 对照站立、走近、转身、落座、左右换手、抓稳、移鞋、释放、躺下、呼吸、唤醒、反向穿鞋、站起。同步角色根节点、床沿、鞋子、手指和被子权重。保留用户选定的自由镜头与点地操作。
3. 用抓握权重区分伸手和满握。V42 中换手时让前臂先绕开前裙，随抓握平滑退出，满握以鞋子目标为准。用肩肘腕长度限制目标可达范围，平滑肘部方向，分别测左右手。别用挪动验收目标掩盖误差。
4. 核对每帧恢复姿态、IK、弹簧、蒙皮及碰撞的顺序。原始模型只读，在候选入口实现。输出异常帧、抓握误差、手脚漂移和中断恢复结果。衣物仍穿透时将相交网格及动作时间交给 cloth，随后调用 qa。

## 可复用运行时

优先复用 [动作状态机和 IK](runtime-templates/actions.mjs)。从宿主传入节点、手腕目标、障碍和骨架姿态。 参见[组合与测试](../anime-pilot-control/references/runtime.md)。
