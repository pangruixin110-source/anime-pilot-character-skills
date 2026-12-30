# PilotRooms 兼容示例（外部项目）

下列命令仅供拥有相同目录、网格与测试脚本的项目参考。仓库不附带 stage 文件。运行前先核对当前版本，旧版示例不代表默认版本。

在 Skill 目录执行以下只读检查。服务未启动可省略 --port。脚本自动读已发布 HTML 的版本，--version 指定比对目标。--spawn X Z 覆盖自动解析。只适用于沿用当前 320 列、每米 10 格、地面高度厘米制的布局及相同资源名。换坐标系或资产时先相应调整。

    python -X utf8 scripts/check_rooms.py --root "<project>" --port 4190

检查发布文件与构建产物、HTTP 正文、出生点、门两侧落脚格和跨区连通。四邻域连通检查无法代替实际射线、动画、衣物和帧率验收。服务异常先检查监听进程和网页内容。端口空闲时在项目根运行以下命令并保持会话，冲突时另选空闲端口，勿终止无关服务。

    python -m http.server 4190 --bind 127.0.0.1 --directory public/bedroom-r0014

## 文件分工与易错点

- pilot22.ts 是浏览器入口。stage16/convert.py、lights.json 提供 NVIDIA OpenUSD 转换线索和灯位。检查外部贴图与 MDL 转换损失。modern.glb 与 sandrone_original.glb 为发布副本。
- stage20/retarget.ts、anime_pilot_gaits.json、sandrone_springs.ts、toon_original.ts 提供原 Anime Pilot 步态、弹簧与角色着色。保留当前九个动作。用户曾拒绝带明显摇头的 CMU 步态。早期 V9/V10/V12 与旧卧室交互需逐项核实，当前弹簧不能证明 GPU 布料或床交互仍在工作。
- stage15/nav.ts 负责射线和相机避障。stage21/geo.py、map.py 读取模型生成基础网格。stage22/nav.py 复用 stage21/grid.npz，叠加家具与门，写 layout.json。世界坐标 (x,y,z) 对应平面 (x,-z)。更换建筑要重新生成基础网格并校准轴、网格范围、门位置及地面高度，旧 Mesh 编号不可直接套用。
- stage22/house.ts 处理床、门、拾取和路径。当前 14 个通道在同一建筑内切换。stage22/interior.ts 布置卧室并应用环境反射和材质，部分家具来自原建筑节点。get.py 获取 Poly Haven 贴图，已有本地文件时优先复用。tex.json 内嵌图片，避免输出整个文件。
- stage22/build.py 从 pilot21.ts 和 stage21 文件重新生成多项文件，可能覆盖手调的 qa.mjs、house.ts、nav.py 等。先读生成器和差异。仅改室内材质时直接打包入口。后续版本复制独立候选，更新 import、资源路径、缓存参数和打包器引用，避免覆盖历史版本。

## 构建与验证

以下命令以 V22 为例，在项目根运行并按候选版本调整。修改占地才需要重建导航。

    python -X utf8 stage22/nav.py
    ./node_modules/.bin/esbuild.cmd pilot22.ts --bundle --format=esm --outfile=stage22/app.js
    node stage22/qa.mjs

无参数 QA 借用本地服务的模型并拦截页面和 JS 测试候选版。它写入 stage22 截图。检查 pageerror、timeout、移动前后坐标、门标签、最终错误数组和截图，不能只看进程退出码。旧像素点可能被家具挡住，先确认实际可达位置。门测试包含模拟更新，另用真实鼠标走一次完整路线。验证拖拽不误走、WASD 无位移、点地绕障、门双向落点和镜头遮挡。

确认候选通过并保留回退副本后，按任务更新 public/bedroom-r0014 下的 index.html、app.js 和变更的依赖。pack.py 从发布目录读取，打包前核对包含的资源，指定成品目录并避免误覆盖。

    python -X utf8 stage22/pack.py "<成品目录>"
    node stage22/qa.mjs "http://127.0.0.1:4190/?v=22"
    node stage22/qa.mjs "file:///<成品绝对路径>/Modern-House-XR.html"

有 URL 参数的 QA 只做页面加载与悬停截图。分开保存每次输出，检查离线无缺图、无意外外部依赖。最终再运行 Skill 的只读检查。
