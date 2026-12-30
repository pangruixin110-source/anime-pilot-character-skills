# 从 V42 迁移互动运行时

## 导出与安装

本目录的 [交互适配器](../examples/interaction.mjs) 将动作、衣物和检测连接在一起。整个仓库解压后在根目录执行，已安装技能则从 Codex 技能目录运行 scripts/export_runtime.py 的实际路径。

~~~sh
python -X utf8 skills/anime-pilot-control/scripts/export_runtime.py ../my-project/src/pilot
cd ../my-project
npm install three@0.174.0 three-mesh-bvh@0.9.2
~~~

输出路径必须是新目录。使用 ES 模块打包工具，确保项目只加载一份 Three.js。已使用其他版本时先在分支验证材质编译和 BVH 兼容性。以下是项目适配函数，参数由调用方提供。坐标采用米制、Y 向上、单位缩放。把家具和骨架的缩放烘焙到派生副本。运行时不写入模型文件。

~~~js
import {attach} from './pilot/interaction.mjs'
import {meshObstacles} from './pilot/actions.mjs'
import {sampleHeight} from './pilot/cloth.mjs'

export function setup({actor, front, glove, arms, joints, poses, mattress, frame, width, length, fixed}) {
  const bed = {frame, width, length, edge: 0.06}
  bed.height = sampleHeight(frame, [mattress], {...bed, n:32})
  return attach({
    actor, garment:front, pin:i=>fixed.has(i), joints, poses, bed,
    arms: arms.map(({bones, targets}, index)=>({
      index, bones, radius:0.033,
      targets(state, phase) {
        return {...targets(state, phase), obstacles:meshObstacles(front, 10, 0.014)}
      }
    })),
    pairs:[['glove','garment']], auditMeshes:{glove}
  })
}
~~~

- actor 是可独立移动的角色根节点。front、glove 是单个 Mesh 或 SkinnedMesh，fixed 是固定顶点编号集合。多个衣片请分别调用 bindCloth。顶点位置使用模型绑定后的真实几何，重新导出后要重新核对编号。高密网格应先评估帧耗时。
- arms 最多两项。每项 bones 为 {upper,elbow,hand}，值为唯一节点名或对象。targets 返回 {park,ankle,drop,pole,side,arc,shoe,gripPoint}。前三项为腕部停靠、鞋口和落点的世界位置或 Object3D，pole、side 为世界空间的肘部弯曲与外侧单位方向，arc 为米。鞋子可省略，提供时使用独立道具和握持锚点，物件原点应在抓取处。原鞋显隐、鞋的旋转和手指弯曲由宿主按 phase.curl、phase.u、phase.fall 控制。
- poses 为 {sit:{anchor,rotations},lie:{anchor,rotations}}。anchor 是角色根节点的目标世界变换，rotations 按 joints 顺序填局部四元数，未列的手臂关节追加在末尾。挂载前把角色置于站姿。已有动作混合器可用 onPose(state) 在 IK 前写入基础姿势。游戏寻路与根节点移动要和 poseTrack 分时执行。切换位置时重新绑定站立基线。
- frame 是床面中心的局部坐标系。采样范围需完全落在实体上，射线无命中会报错。移动刚体时跟随 frame，改变床面形状后重采样。edge 让靠边顶点优先向外滑。仅适合单值高度场，复杂床沿与墙角需增加碰撞代理。

## 触发和检测

~~~js
// app = setup(config)
app.command('sit')   // 也支持 toggle、bare、lie、sleep、wake、stand
let accumulator = 0
function update(seconds) {
  accumulator += Math.min(seconds, 0.1)
  while (accumulator >= 1/60) {
    const {state, results, cloth} = app.step()
    // 验收期间在这里调用 app.measure() 并保存状态与帧号
    accumulator -= 1/60
  }
}
// 切换项目或卸载时调用 app.dispose()
~~~

[动作模块](../../anime-pilot-action-ik/runtime-templates/actions.mjs) 保留 V42 的双脚分时、反向穿鞋、肘部候选搜索和侧向绕行。IK 目标不可达时返回 error，gap 小于零表示仍有碰撞。动画时钟可以独立使用。

[衣物模块](../../anime-pilot-cloth-contact/runtime-templates/cloth.mjs) 用世界坐标 XPBD 边长约束、固定点、胶囊及高度场。WebGL 材质需要 skinning_vertex 着色器插入点，自定义节点材质需另行适配。快速移动的关节可传 movingSphere，瞬移后重置，跨层可传 particleLayer(inner.points,radius)，每步先更新内层。碰撞修正优先于 maxOffset，监控 stretch。支持球体线性扫掠，不提供全网格连续检测。

[被子模块](../../anime-pilot-cloth-contact/runtime-templates/quilt.mjs) 用 createQuilt(footFrame,{width,length,support}) 创建网格。footFrame 位于床尾中央，局部 +Z 指向床头，support(x,z) 返回床面和当前人体上表面的局部高度最大值。每个固定步调用 quilt.step(state.recline)，卸载调用 quilt.dispose()。人体高度场由宿主提供，不能直接把床中央的高度函数当作床尾坐标。

[检查模块](../../anime-pilot-qa/runtime-templates/contact.mjs) 使用形变后的顶点更新 BVH，输出三角形相交对次和接触深度。sampled 为零、peak 为 null 时缺少覆盖。orbitViews(camera,center,{radius}) 生成 12 个相机，渲染、截图、遮挡复查由宿主完成。测量结果需要宿主转换后才能写成旧版 audit.json。

## 测试范围

在仓库根运行 npm ci --ignore-scripts 和 npm test。tests/runtime.test.mjs 使用两套程序化蒙皮测试件，骨骼名称、臂长和家具位置朝向不同。覆盖状态反转、抓取、障碍绕行、衣物、被子、检测及相机。实际宿主还应对照基础姿势、穿脱鞋、睡眠及起身，记录抓握误差、异常帧、材质和帧耗时。测试件通过不代表任意角色都无需标定。
