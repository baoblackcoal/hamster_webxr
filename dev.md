# 栗子的小屋开发指南

这是一个用 Vite 和 Three.js 实现的静态网站。网页与 WebXR 共用同一只仓鼠和同一套动作逻辑。网页由虚拟饲主伸手，进入 MR 后由头显追踪的手或手柄接替。

[正式站点](https://lizi-hamster.pages.dev/) · [20 秒动作演示](design/lizi.mp4) · [玩法与操作](README.md) · [需求与验收记录](plan.md) · [角色设定图](design/characters.png)

## 第一次运行

本项目用 Node.js 24、npm 和已安装的 Google Chrome 开发。以下命令在项目根目录的 PowerShell 中执行。依赖由 `package-lock.json` 锁定。测试使用 `playwright-core` 调用系统 Chrome，无需先配置头显、浏览器扩展或 Cloudflare 账号。

```powershell
node --version
npm.cmd ci
npm.cmd run dev
```

打开终端显示的本地地址。已有完整依赖时，日常启动只需最后一条命令。

**先用一分钟熟悉交互。** 按 `3`，等栗子自己跳上手掌。按 `2`，它应眯眼蹭手并留在掌心。再按 `3`，看它走跳回垫子。按 `1` 观察进食和脸颊变化。放下鼠标，等它主动探路。按 `4` 和 `5` 分别试跑轮、哄睡，重复按键可结束对应动作。

另开终端做快速检查。前两条直接运行逻辑测试，最后一条构建静态站点到 `dist/`。

```powershell
node tests/pointer.mjs
node tests/journey.mjs
npm.cmd run build
```

## 改功能时从哪里入手

| 想改的内容 | 先读这里 | 改完优先检查 |
| --- | --- | --- |
| 摄像机、光照、鼠标点选、拖动和双指缩放 | [main.js](src/main.js) | [网页](tests/web.mjs)与[触屏](tests/touch.mjs) |
| 仓鼠体型、眼睛、颊囊、四肢与毛发 | [mochi.js](src/mochi.js)、[paws.js](src/paws.js) 与 [hamster.js](src/hamster.js) 的 `pose()` | 喂食、掌心洗脸、跑轮、侧视轮廓 |
| 饲主手臂、掌心朝向、递食位置 | [person.js](src/person.js) | 伸手时机、脚爪接触、收手路径 |
| 小屋、跑轮、食盆、垫子、材质 | [room.js](src/room.js) 与 [shapes.js](src/shapes.js) | 物体命中范围、行走终点、阴影 |
| 何时做动作、如何被打断 | [behavior.js](src/behavior.js) 的 `act()`、`finish()`、`update()` | 连续操作、自动活动被接管 |
| 自主活动次序、掌心小动作 | [habits.js](src/habits.js) | `npm.cmd run test:life` |
| 左右颊囊与进食时机 | [pouches.js](src/pouches.js)、[behavior.js](src/behavior.js) | `npm.cmd run test:tuck`、`npm.cmd run test:mochi` |
| 路线、起跳、落地、等手、回程 | [journey.js](src/journey.js) | `node tests/journey.mjs`，再测 MR |
| 中文按钮、快捷键、提示音、移动布局 | [ui.js](src/ui.js)、[style.css](src/style.css)、[index.html](index.html) | 网页工具栏和 MR 菜单的动作顺序 |
| 食物与补给 | [stock.js](src/stock.js)、[xr-food.js](src/xr-food.js) | 按每个实物单独记录拿取、进食和补给，网页与 MR 共用状态 |
| 刨土与扑蝶 | [garden.js](src/garden.js)、[behavior.js](src/behavior.js) | 土面凹陷、颗粒、花朵落点与低飞路径 |
| 心情与体力 | [mood.js](src/mood.js)、[hamster.js](src/hamster.js) | 重复抓取会降低耐心，休息恢复精力，生气时显示眉毛与下弯的嘴 |
| 进出睡屋 | [nest.js](src/nest.js)、[room.js](src/room.js) | 房屋局部坐标、拱门入口、棉垫位置与抓放范围 |
| 放置、双手输入、菜单、退出恢复 | [xr.js](src/xr.js) 的 `initXR()` | `npm.cmd run test:xr` |
| 手模型、射线、捏合、掌心邀请 | [xr-hand.js](src/xr-hand.js)、[xr-pointer.js](src/xr-pointer.js)、[xr-pinch.js](src/xr-pinch.js)、[xr-palm.js](src/xr-palm.js) | `test:hands` 和 `test:palm` |

角色、手和道具由 Three.js 实时生成。[设定九宫格](design/characters.png)用于核对造型和配色，[生图记录](design/prompt.md)保留参考图的制作过程。网页远景来自 [room.png](public/room.png)。改角色外形直接改模型，改远景才需要替换背景图。

## 一帧里发生了什么

`main.js` 的 `renderer.setAnimationLoop()` 是唯一的渲染入口。先用 `game.update(dt, isXR, mobile)` 计算动作和姿态，再由 `view()` 调整网页镜头，或由 `xr.update(frame, state)` 读取当帧头显和双手，最后渲染。新增动画沿用这个循环。动作时间 `dt` 使用秒，单帧最多推进 0.1 秒。手势计时使用 `performance.now()` 的毫秒值。

**排查动作先看状态。** 在浏览器控制台运行下面一行，或在开发者工具里观察 `body` 的属性。

```js
console.table({ ...document.body.dataset })
```

| 属性 | 读法 |
| --- | --- |
| `data-action` | 当前主动作，例如 `idle`、`feed`、`hold`、`sleep` |
| `data-activity` | `auto` 或 `manual`，用于区分自主活动与手动交互 |
| `data-phase` | 捧起路线的当前阶段。只有进入 `palm` 才表示已经上手 |
| `data-palm` | 掌心动作，例如 `wash`、`nap`、`nuzzle` |
| `data-pouch` | 储粮量超过 0.72 时标为 `full`，其余时间为空 |

这些属性是观察结果。触发动作走 `game.act(id)`，直接改 DOM 属性不会改变内部状态。写浏览器测试时优先等待具体阶段，例如 `await page.waitForSelector('body[data-phase="palm"]')`。只等待 `hold` 很容易截到还在路上的栗子。

## 动作设计中最有用的经验

### 新增一个动作

以增加一种自主活动为例，先在 `behavior.js` 的 `intervals` 里给它持续时间，在 `update()` 中生成姿态参数，再加入 `habits.js` 的 `routine()`。已有的转头、闻嗅、眯眼或伸展参数可以组合使用。需要新关节表现时，再改 `hamster.js`。最后更新 [life.mjs](tests/life.mjs) 的预期活动，验证它能自然结束，也能响应人中途点击。

- `enter()` 重置当前动作计时。`finish(next)` 记录下一动作和退出起点。连续点击时保留最后的请求，让当前动作先收尾，避免瞬移或手臂突然消失。
- 主动哄睡会等人唤醒，自主小睡有时限。自主活动只打乱部分顺序，保留觅食、储粮、藏粮之间的关系。测试应检查活动覆盖和前置条件，避免锁死随机顺序。
- 仅发生在手上的小动作写进 `palmActivity()`，保持主动作 `hold`。掌心抚摸是短暂覆盖，结束后继续待在手上。
- 新增可点击按钮还要同步 `ui.js` 的动作、名称、图标，检查 `xr-menu.js` 的按钮间距、替代文本和命中映射。多个 IWER 用例按按钮序号定位，改顺序时一并检查。

### 掌上照护

`hold` 状态下的 `care` 记录进食、入睡和唤醒，保持原来的承托手和路线。食物在食盘、指尖、爪间共享造型。取食由 `xr-food.js` 比较两指中点与道具距离，喂食用嘴部世界坐标，交接后短暂阻止松手误触。只在食物送达时启动咀嚼。音乐与音效由 `audio.js` 分轨合成，首次交互解锁音频上下文。

### 让脚爪贴地、贴手

正常去程为 `approach → down → floor → onto → palm`。回程为 `off → back → up → home → done`。先走再跳，起跳前有蓄力，落地后有缓冲。手在半空撤走时有 `miss` 分支，先落地再决定下一步。中途取消也要检查落地和返回。

| 坐标或量 | 约定 |
| --- | --- |
| XR 头显、关节、射线 | 以米为单位，使用 `local` 参考空间 |
| `world` 局部坐标 | 原点是放置点，Y 向上，正 Z 指向垫子前方。MR 每单位等于 0.062 米 |
| `pet.pivot` 与 `pet.root` | 前者负责整体位置，后者负责朝向、抬升和身体起伏。上手后避免把 `lift` 加两次 |
| 手掌可达范围 | 当前局部条件是 `-0.65 < y < 2.72`、`z > 1.45` 且水平距离小于 10。跳上去还需走到手边 |

[platform.js](src/platform.js) 定义活动台的横纵半径、中心和前沿。当前格纹垫约宽 78 厘米、深 68 厘米。调整尺寸时保持场景比例和手部关节大小，使用 `onPlatform` 检查落点和食物摆放，使用 `front` 计算沿垫边走跳的目标点。网页左下角切换全景，MR 中可直接绕行。

[mochi.js](src/mochi.js) 使用球面 UV 毛流纹理、顶点花色和锥形绒毛。脸部两侧的形变分别作用于面部和相同位置的绒毛。贴近观察时应检查眼皮、嘴角与鼓腮区域是否穿插。毛发不参与手指命中判断。

在 `xr.js` 用 `world.worldToLocal()` 将掌心转到路线坐标。这个方法会原地修改向量，传副本以免破坏手模型。跳跃用高度差和重力计算，局部重力是 `9.81 / 0.062`。改场景比例时一起核对重力、落点、手掌承托偏移和测试里的固定距离。

曾经用平滑插值跟随手掌，快速起身时栗子会落后。现在只在 `state.onHand` 时用当帧掌心校准位置。提前绑定会让栗子从垫子直接飞过去。网页镜头会为前景小跑拉远，截图要检查脚爪有没有被导航栏遮住。回程结束后，固定像素点选需等镜头复位。

## MR 调试速查

首次调试用 Chrome 的 **Immersive Web Emulator**。给当前站点启用扩展，刷新页面，进入 MR，先确认放置，再测试移动。放置前光环跟随视线属正常现象。需要关节时切到 Hand 模式。

| 想模拟的动作 | IWE 2.0.0 手动操作 |
| --- | --- |
| 接管视角 | 点击顶部圆形播放键 ▶，移动鼠标转头，按 Esc 释放鼠标 |
| 前后左右移动 | 按住键盘**左侧 Shift** 再按 W、S、A、D。单按 WASD 默认驱动左摇杆 |
| 蹲下、起身 | 左 Shift 配合 ↓ 或 ↑，单次约 5 厘米 |
| 右手掌心朝上 | 放置后将 Hand [R] 的 Rot Z 设置为 3.14，Pose 选 default，保持 Pinch 为 0 |
| 模拟手捏取食物 | 将空闲手的指尖移近食物，看到金圈后保持捏合，送到栗子嘴边喂食，或在垫子上松开以移动食物。每份食物消耗后独立计时 5 秒，在垫外松手则立即归位 |
| 直接调整位置 | 点击眼镜图标打开 Headset position |

此前用脚本设置头显位置可以移动，但手动单按 W 没有效果。两条输入路径要分开测。[IWER 操作说明](https://iwsdk.dev/guides/02-testing-experience.html#iwer-controls)可用于核对按键。

### 常见问题与定位顺序

| 现象 | 先查什么 |
| --- | --- |
| 没有手或射线 | 检查会话是否允许手部追踪、`input.hand` 和腕部关节是否有效。每侧优先用能追踪到腕部的手。射线优先用 `targetRaySpace`，缺失时用食指末节。仅当瞄准台面上方的照护菜单才绘制射线，捏取食物或摊手邀请期间不绘制 |
| 捏合没反应或连点 | 旧版只监听 `select`，指尖距离从 109 毫米缩到 2 毫米仍可能无事件。当前合并关节、按键和原生事件。指尖相距不超过 21 毫米触发，张开到至少 34 毫米且按键释放后重新允许触发。关节短暂丢失不能当作松手 |
| 摊手没有绿环 | 先唤醒栗子并停止移动。检查左右手法向符号、至少三根非拇指伸展、拇指与食指间距大于 37 毫米。稳定约 520 毫秒，掌心偏移超过 43 毫米会重新计时。保持摊手不会重复触发，翻下再摊开可重新邀请 |
| 绿环已满，仍停在地上 | 查看 `data-phase`。若是 `floor`，把手移到垫子前方并降低到接近垫面的高度。摊手邀请时应保持掌心向上，途中翻手会取消 |
| 下蹲后菜单离开视野或误触 | `src/platform.js` 用站高的 10 倍和 5 倍分别设置菜单与提示条高度。`xr-menu.js` 每次放置时调用 `anchor()`，之后只在捏住标题栏时平移。转头或下蹲后应回看原空间位置。`faceViewer()` 让提示朝向观察者，低视角下垫底半透明。移动期间过滤指尖擦过，普通按钮停留 65 毫秒，移位和退出停留 420 毫秒 |
| 单手掉线后栗子悬空 | 检查 `holder` 的输入源身份、`lostAt` 和 `game.disconnect()`。超过 420 毫秒开始返回。另一只手出现时也不能抢走承托权 |
| 退出 MR 后网页异常 | 检查 `restore()` 是否清掉手势、放置环、菜单和射线，并恢复场景比例、地面、虚拟饲主、相机尺寸和互动状态 |

没有可用的水平面命中时，放置环在视线前方约 68 厘米再下移 17 厘米。**地板是放置平面的延伸**，当前没有桌沿、台阶、现实深度遮挡或跨会话锚点。IWER 单视图通过后，真机仍需验证透视、双眼比例、真实桌面命中、手部遮挡与长时间帧率。

## 选测试和读结果

| 命令 | 覆盖范围 |
| --- | --- |
| `npm.cmd test` | 构建、射线与手势逻辑、桌面、触屏、MR 手柄、双手、移动和掌心邀请 |
| `npm.cmd run test:life` | 另跑路线与生活习性。覆盖多帧率、取消、掌心动作、两种进食和自主睡醒。**这组不在默认测试内** |
| `npm.cmd run test:xr` | 集中跑模拟头显相关用例 |
| `npm.cmd run test:garden` | 检查食物搬动、窝内进食、刨土、跑轮选择、情绪、访花与扑蝶 |
| `node tests/bites.mjs` | 比较三种进食声的峰值、均方根和高频变化，输出 9 秒试听 |
| `npm.cmd run test:nest` | 检查网页拖放、菜单空间定位、抓放和进出睡屋 |
| `npm.cmd run test:care` | 检查两手协作、四种食物的 5 秒补给、掌心睡醒、声音与静音 |
| `npm.cmd run test:hands` | 双手画面、仅靠关节捏合、近触、断开与恢复 |
| `npm.cmd run test:palm` | 摊手邀请、握拳和快速翻转的反例、左右手承托、取消与重复邀请 |
| `npm.cmd run test:movement` | 前后左右、下蹲、起身、低头重新放置和移动误触 |

这些 npm 测试脚本会先构建。直接运行浏览器脚本前先构建一次，默认使用现有 `dist/`，不会自动读取开发服务器的改动。若一直测到旧版，先检查 `$env:SITE`，再检查构建时间。若提示端口占用，查看脚本开头的 `preview` 配置，避免同一用例并行运行。

截图在 `test-output/`，不会发布。先看异常和动作阶段，再对照截图。射线测试会检查颜色像素，移动与掌心测试还会读取 Three.js 世界矩阵。若调整场景节点或实例网格顺序，检查 [movement.mjs](tests/movement.mjs) 和 [palm.mjs](tests/palm.mjs) 的节点查找逻辑。

### 需要操作已打开的 Chrome 标签页时

常规自动化把项目锁定的 IWER 注入独立测试浏览器。要调试已打开的插件页面，可在 MCP 客户端配置以下服务。已有 `iwer` 时直接复用。

```json
{
  "mcpServers": {
    "iwer": {
      "command": "npx",
      "args": ["-y", "@iwer/extension-bridge"]
    }
  }
}
```

独立脚本 `npm.cmd run test:bridge` 只检查桥接器版本和工具列表。加 `-- --live` 才会操作前台标签页。先恢复默认 Quest 3 姿态，进入 MR 并停留在放置环，按需确认 Allow。桥接器使用本机端口 8723，已有 MCP 服务时避免重复启动。实测截图在 `test-output/bridge/`。

## 发布与复测

[wrangler.jsonc](wrangler.jsonc) 指向已有 Cloudflare Pages 项目 `lizi-hamster`。在确定要更新正式站时运行下列命令。部署脚本会重新构建并把 `dist/` 发布到 `main`，无需新建项目。未登录时先运行 `npx.cmd wrangler login`。

```powershell
npm.cmd run deploy
```

用固定网址验证，先比较线上入口引用的脚本名，排除旧缓存。下面的例子会在测试结束后恢复原来的 `SITE`，也可以按改动缩小用例范围。

```powershell
$previousSite = $env:SITE
try {
    $env:SITE = 'https://lizi-hamster.pages.dev/'
    $html = (curl.exe -fsSL --max-time 20 $env:SITE) -join "`n"
    $entry = (Get-ChildItem -Path 'dist/assets/index-*.js' | Select-Object -First 1).Name
    if (!$entry -or !$html.Contains($entry)) { throw '请检查部署状态或等待缓存更新' }
    foreach ($case in 'web', 'touch', 'hands', 'palm', 'movement', 'care', 'life') {
        node "tests/$case.mjs"
        if ($LASTEXITCODE -ne 0) { throw "$case 测试失败" }
    }
} finally {
    $env:SITE = $previousSite
}
```

若命令行能打开网站、Chrome 却报 `ERR_CONNECTION_CLOSED`，检查 [chrome.mjs](tests/chrome.mjs) 和当前终端的 `HTTPS_PROXY`。配置了 `SITE` 时测试浏览器会沿用该代理。发布后退出旧 MR 会话、刷新页面再进入，确保加载新版脚本。

## 复核 D 档造型

运行 `npm run test:portrait`。测试页使用和应用相同的角色、光源和姿态函数，固定正交相机，统一画幅为 627 × 627 像素。左栏通过 CSS 展示四宫格右下角，右栏在 Chrome 中实时渲染。截图位于 `test-output/d-front.png`，四档效果位于 `test-output/d-sequence.png`。

参考尺寸按 D 图手动估读。模型宽度取发生形变后的网格顶点投影范围，眼距、耳距和两脚间距取对应节点的中心距离。测量不包括胡须与外层绒毛。测试另查 18 枚指甲、四档脸宽递增、趴卧和跑动时的下颌高度。该测试只能比较选定的几何尺寸。实际网页使用透视相机，视角、表情和投影大小均会变化，需配合 `npm run test:mochi` 查看连续喂食和回窝取食。

## 复测瓜子入嘴

`npm.cmd run test:tuck` 在 Chrome 里将两颗瓜子分别拖到两次独立会话中的左右嘴角，并按固定时刻采样。前 1.68 秒嗑壳，随后把瓜子送到嘴角，至 2.12 秒完全入嘴才登记藏粮。对应侧用 0.46 秒鼓起。该测试同时验证打断发生在入嘴前后时的库存。生成的截图在 `test-output/tuck/comparison.png`。

设置环境变量 `BEFORE` 为本地旧版构建目录可增加修改前一行。设置 `SITE` 则用指定网址验证新版。网页与 MR 将食物交接点转换到头部局部坐标，按横向位置选择颊囊。在嘴中央喂食时优先选择较空的一侧。自动化测试另通过 `tests/care.mjs` 检查 MR 右侧手喂和掌心左侧喂食。
