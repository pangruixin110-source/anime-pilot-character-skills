# V72 渲染模板 · v1.4.0

适用于 Three.js 0.174.0、WebGL 2、Y 轴向上、右手坐标系。建议一单位一米。示例只用程序生成的场景、角色和光照。原项目的 GLB、探针数据、HDRI、美术资源、动作和 UI 都由接入项目提供。运行时读取已烘焙数据，Blender 离线烘焙不在此包内。

## 三分钟试运行

新建空目录，把运行时压缩包解压到其中的 pilot 目录，确认有 pilot/index.html。在空目录执行以下命令。已有项目使用自己的构建工具和同一份 Three.js。

~~~sh
npm install three@0.174.0 three-mesh-bvh@0.9.2
python -m http.server 8080 --bind 127.0.0.1
~~~

打开 [庭院](http://127.0.0.1:8080/pilot/index.html) 和 [展厅](http://127.0.0.1:8080/pilot/index.html?scene=1)。拖拽环绕、滚轮缩放，点击三个时段。示例 import map 假定 node_modules 与 pilot 同级。换目录后相应调整 index.html 中两个路径。浏览器直接双击文件可能阻止模块加载。纯渲染只依赖 three，动作碰撞模板另用 three-mesh-bvh。

从仓库导出同一套文件时，在仓库根目录执行以下命令。目标必须是新目录。

~~~sh
python -X utf8 skills/anime-pilot-control/scripts/export_runtime.py ../my-project/pilot
~~~

## 接入自己的 GLB

以下示例放在项目根模块，使用支持 three/addons 的打包器。将 URL 换成项目资源。导入前先定位模型原点，检查单位、法线、贴图路径与资产许可。world 和 actor 为独立根对象。模板不改文件，不接管角色动作和相机。

~~~js
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createRender, loadAssets, lightPool} from './pilot/render.mjs'

const renderer = new THREE.WebGLRenderer({antialias: true})
renderer.setSize(innerWidth, innerHeight)
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, innerWidth/innerHeight, .03, 150)
camera.position.set(3, 1.6, 5)
camera.lookAt(0, 1, 0)

const loader = new GLTFLoader()
const [house, character, assets] = await Promise.all([
  loader.loadAsync('./room.glb'),
  loader.loadAsync('./actor.glb'),
  loadAssets({hdr: './sky.hdr', maps: {
    stone: {map:'./color.jpg', normalMap:'./normal.jpg', roughnessMap:'./roughness.jpg'}
  }})
])
const world = house.scene, actor = character.scene
scene.add(world, actor)
const pool = lightPool(scene, [[0,2.5,0],[3,2.5,-1]])
const api = createRender({
  renderer, scene, world, actor, lamps:pool.lamps, environment:assets.environment,
  surface(mesh, material, slot) {
    const role = material.userData.role ?? mesh.userData.role
    if (role === 'ground') return {pbr:assets.materials.stone, reflect:'floor'}
    if (role === 'leaf') return {leaf:true}
    if (role === 'window') return {reflect:'glass',pbr:{transparent:true,opacity:.22,depthWrite:false}}
    if (role === 'seat') return {reflect:'leather'}
    if (material.metalness > .5) return {reflect:'metal'}
    return {}
  }
})
await api.warmup(camera)
const clock = new THREE.Clock(), focus = new THREE.Vector3()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1)
  // 在这里先更新动画、衣物与自由镜头。
  actor.getWorldPosition(focus)
  pool.update(focus)
  api.update(camera, dt, {position:focus})
  renderer.render(scene, camera)
})
// api.setPhase(1) 平滑切换黄昏。api.setPhase(2, true) 立即切到夜间。
// 离开页面时依次调用 renderer.setAnimationLoop(null)、api.dispose()、
// pool.dispose()、assets.dispose()，再释放自有 GLB、纹理和 renderer。
~~~

## 参数及适配边界

| 模块 | 接入要点 |
|---|---|
| render.mjs | 先添加网格再调用 createRender。surface 在初始化时对每个标准或物理材质槽调用一次。返回 false 跳过，空对象使用默认光照。role 是示例自定义字段，未标注的 GLB 需要自己映射。pbr 接受 Three 材质属性。|
| assets.mjs | loadAssets 支持 URL、Blob URL 与 data URL。map、emissiveMap 用 sRGB，法线和粗糙度用线性数据。buffers 的每项为 {data,gzip}，data 为 Base64 或字节，默认 gzip。unpack 依赖 DecompressionStream。|
| sky.mjs | 输入线性等距柱状 HDR 纹理。背景保留原图，较大 RGBA 数据纹理另取 512×256 环境采样。rotation 为弧度。sky:false 仅关闭天空球。profiles 传三个与 periods 同结构的配置，方向是从表面指向太阳。 |
| probes.mjs | bounce、occlusion 和 opening 均可省略。模型换位置后必须更新空间边界。window:true 只给选定受光面加窗光近似。|
| reflection.mjs | reflect 支持 glass、metal、leather、floor。双缓冲立方体按面更新，reflections 默认 size 128、near 0.09、far 38、activeMs 10、idleMs 28。skip(mesh,probePosition) 控制反射独占剔除，使用 userData.skipReflection 时不要覆盖默认回调。切室或瞬移后 update 的第三个参数传 {force:true}。reflections:false 关闭。|
| landscape.mjs | terrain 返回新几何，height(x,y,z) 返回世界高度。groundSampler 依赖静态地面，变换后重建。grass 使用 bounds=[xmin,zmin,xmax,zmax]、heightAt(x,z)、accept(x,y,z)、seed。instances 接受单个静态树模、[x,z,高度,绕Y弧度,横向倍率] 数组和采样器。叶网格通过 surface 返回 leaf:true。草与树林按世界坐标生成，加入单位变换组，参考 demo.mjs。|
| 远景 | treeAtlas(renderer,[原型A,原型B],512) 返回调用者管理的渲染目标。保留至使用结束再 dispose。woodland 接收 atlas 纹理、center=[x,z]、radius=[内径向距离,外径向距离]、heightAt、clusters、scale、seed。与 createRender 共享 phase={value:0}、sunDirection={value:new THREE.Vector3()}。远树使用十字贴片，近处使用立体树。|
| toon-light.mjs | 对已有 Anime Pilot 卡通材质用 bindToonLight(actor)，传入 onActor:bridge.update。检查 bridge.count，卸载时 bridge.dispose()。其他着色器可自己消费 onActor 的 ray、color、bounce、weights、dim。bounce 是 Vector3，颜色要用 setRGB(x,y,z)。普通 PBR 角色直接接受场景灯光。|
| benchmark.mjs | benchmark(renderer,draw,options) 在前台运行，先暂停主循环。prepare 切换时段、设置相机宽高比和固定机位。draw 要实际绘制。默认预热 30 帧再收集 120 个间隔。stats 传 api.stats，interval 是完整反射周期毫秒。readback:true 加入同步像素回读，开销与常规测试不同。|

### 探针数据

每个体积需要 size=[nx,nz,ny]、min=[x,y,z]、extent=[宽,高,深]、bytes=Uint8Array。size 使用存储顺序，min 与 extent 使用世界 XYZ。X 最快、Z 次之、Y 最慢。GI 为白天、黄昏、夜间顺序拼接的 RGB，线性值编码为 round(sqrt(value)*192) 并截到 0…255，共 9×nx×nz×ny 字节。AO 是单通道遮挡率，0 表示无遮挡。自带示例用小型合成体积。换场景请重新生成或省略，不复用旧坐标。

opening 使用世界坐标 center、正交单位向量 right 与 up、halfSize 为 Vector2 半宽半高。近似窗光不做真实遮挡求交。需要真实遮挡时用 shadow:true，并由项目开启 renderer.shadowMap、设置 sun.shadow.camera 和投射、接收标志。dim 取 0 到 1。模型移动时可将胸口世界点作为 position，控制角色探针采样高度。

### 兼容与回退

限定 Three.js r174 的着色器插入点。fastLights 默认开启，仅替换材质本地片段，不写全局 ShaderChunk，点光阴影保留原分支。遇到自定义编译钩子冲突时设 fastLights:false 或令 surface 返回 false。先做 warmup 再启动渲染；编译失败后 dispose 并检查控制台，不采信失败帧的性能。使用一个渲染适配器管理一个场景与渲染器。卸载时恢复原材质、环境和曝光，模板生成的场景几何、图集、实例、原型及自有贴图由接入者管理。保留原型共享材质和纹理直到最后一个使用者卸载。

示例展示接线与回归测试。照片级材质、HDRI、烘焙质量和性能取决于自备资源、相机及硬件。
