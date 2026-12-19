import { aimMenu, menuPoint, observeMenu } from './menu.mjs'
import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4196, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => {
    if (!errors.length) console.error(e)
    errors.push(e.message)
  })
  const pause = (ms) => page.waitForTimeout(ms)
  const snap = (name) => page.screenshot({ path: 'test-output/hands-' + name + '.png' })
  const state = async (id) =>
    page.waitForSelector('body[data-action="' + id + '"]', { timeout: 10000 })
  await observeMenu(page)
  await page.goto(process.env.SITE || 'http://localhost:4196/')
  await state('idle')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    const d = (window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }))
    d.installRuntime({ forceInstall: true })
    d.primaryInputMode = 'hand'
  })
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession)
  const remote = (method, args) =>
    page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [method, args])
  const right = 'hand-right',
    left = 'hand-left'
  const { position: head } = await remote('get_transform', { device: 'headset' })
  const move = (device, x, y, z, anchor = 'target-ray') =>
    remote('set_transform', {
      device,
      position: { x, y: y + head.y, z },
      anchor,
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    })
  const pose = (device, poseId) => remote('set_hand_pose', { device, poseId })
  const aim = aimMenu(page, remote, head)
  const button = (i, device = right) =>
    aim(['feed', 'pet', 'hold', 'wheel', 'sleep'][i] || 'reposition', device)
  const pinch = async (device = right) => {
    await pose(device, 'pinch')
    await pause(360)
    await pose(device, 'point')
    await pause(330)
  }
  await pose(left, 'point')
  await pose(right, 'point')
  await move(left, -0.21, -0.145, -0.395)
  await move(right, 0.21, -0.145, -0.395)
  await pause(650)
  const shot = await snap('before')
  // 放置前画面两侧只有手模型有大面积肤色，分别检查左右手是否真的被画出来。
  const counts = await page.evaluate(async (png) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + png
    await img.decode()
    const { width, height } = img
    const ctx = new OffscreenCanvas(width, height).getContext('2d')
    ctx.drawImage(img, 0, 0)
    return [0, Math.floor((width * 2) / 3)].map((x) => {
      const { data } = ctx.getImageData(x, 0, Math.floor(width / 3), height)
      let pixels = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 190 && data[i + 1] > 110 && data[i + 2] < 195 && data[i] - data[i + 1] > 20)
          pixels++
      }
      return pixels
    })
  }, shot.toString('base64'))
  assert(
    counts.every((n) => n > 800),
    '未检测到双手模型 ' + counts,
  )
  console.log('左右手模型像素', counts)
  for (const id of ['point', 'pinch']) {
    await pose(right, id)
    await pause(380)
    const { anchors } = await remote('get_hand_state', { device: right })
    const a = anchors['index-tip'],
      b = anchors['thumb-tip']
    console.log(id, Math.round(1000 * Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)), 'mm')
  }
  await snap('place')
  await pose(right, 'point')
  await pause(450)
  await button(0)
  await pause(240)
  await pinch()
  await state('feed')
  console.log('仅使用指尖关节放置和喂食通过')
  await pause(1320)
  await snap('feed')
  // 持续捏合不能连续切换。另一只手独立操作。
  await move(right, 0.205, -0.14, -0.37)
  await button(2, left)
  await pause(250)
  await pose(left, 'pinch')
  await state('hold')
  await pause(1950)
  assert.equal(await page.getAttribute('body', 'data-action'), 'hold')
  await pose(left, 'open')
  await move(left, -0.122, -0.113, -0.41, 'grip')
  await page.waitForSelector('body[data-phase="palm"]', { timeout: 11000 })
  await pause(500)
  await snap('left-carry')
  await button(1)
  await pause(300)
  await pinch()
  await page.waitForSelector('body[data-palm="nuzzle"]', { timeout: 3200 })
  assert.equal(await page.getAttribute('body', 'data-phase'), 'palm')
  console.log('左手托住、右手选择抚摸后仍在掌心通过')
  await remote('set_connected', { device: left, connected: false })
  await state('idle')
  console.log('左手捏合、持续抓取及断开后放回通过')
  await remote('set_connected', { device: left, connected: true })
  await pose(left, 'point')
  await move(left, -0.245, -0.14, -0.4)
  // 食指直接碰到头顶和菜单，无需原生 select 事件。
  await move(right, 0, -0.054, -0.67, 'index-tip')
  await state('pet')
  await pause(1670)
  await snap('stroke')
  await move(right, ...(await menuPoint(page, 'sleep')), 'index-tip')
  await state('sleep')
  await pause(1420)
  await snap('sleep')
  await move(right, 0.19, -0.15, -0.32)
  await pause(320)
  await button(4)
  await pinch()
  await state('idle')
  console.log('指尖抚摸、触碰按钮和捏合唤醒通过')
  await button(-1)
  await pinch()
  await snap('relocate')
  await move(right, 0.21, -0.14, -0.36)
  await pinch()
  // 栗子醒来后停在屋门口。重放活动台时仍按栗子的实际位置找它。
  const here = await page.evaluate(() => {
    const face = scene.getObjectByName('mochi-head')
    return face.getWorldPosition(face.position.clone()).toArray()
  })
  await move(right, ...here, 'index-tip')
  await pause(200)
  await pinch()
  await state('hold')
  await move(right, 0.11, -0.108, -0.38, 'grip')
  await page.waitForSelector('body[data-phase="palm"]', { timeout: 11000 })
  await pause(650)
  await snap('pick-up')
  await pinch()
  await state('idle')
  console.log('重新放置、捏合栗子捧起和松手后再次捏合放下通过')
  await page.evaluate(() => sim.activeSession.end())
  await page.waitForSelector('body:not(.immersive)')
  await page.click('#feed')
  await state('feed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  if (server) await server.close()
}
