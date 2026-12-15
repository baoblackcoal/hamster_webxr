import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4198, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => {
    if (!errors.length) console.error(e)
    errors.push(e.message)
  })
  // 只在自动化浏览器中观察 Three.js 的实际场景和相机矩阵。
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) window.scene = o
      if (o.xr) window.renderer = o
    })
  })
  await page.goto(process.env.SITE || 'http://localhost:4198/')
  const state = (id) => page.waitForSelector('body[data-action="' + id + '"]', { timeout: 6000 })
  await state('idle')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession && renderer.xr.isPresenting)
  const pause = (ms) => page.waitForTimeout(ms)
  const remote = (method, args) =>
    page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [method, args])
  const { position: h } = await remote('get_transform', { device: 'headset' })
  const pose = (poseId, device = 'hand-right') => remote('set_hand_pose', { device, poseId })
  const pinch = async () => {
    await pose('pinch')
    await pause(390)
    await pose('point')
    await pause(350)
  }
  await pose('point', 'hand-left')
  await pose('point')
  let prev = [0, 0, 0]
  let focus = { x: h.x, y: h.y - 0.086, z: h.z - 0.68 }
  const walk = async (target, steps = 8) => {
    const gaps = await page.evaluate(
      async ({ prev, target, h, steps, focus }) => {
        const carry = document.body.dataset.action === 'hold'
        const gaps = []
        const send = (method, args) => sim.remote.dispatch(method, args)
        for (let i = 1; i <= steps; i++) {
          const t = (1 - Math.cos((Math.PI * i) / steps)) / 2
          const [x, y, z] = target.map((n, j) => prev[j] + (n - prev[j]) * t)
          for (const [device, sign] of [
            ['headset', 0],
            ['hand-left', -1],
            ['hand-right', 1],
          ]) {
            if (carry && sign === 1) {
              await send('set_transform', {
                device,
                anchor: 'grip',
                position: { x: h.x + x + 0.096, y: h.y + y * 0.54 - 0.145, z: h.z + z - 0.364 },
                orientation: { pitch: 0, yaw: 0, roll: 0 },
              })
              continue
            }
            await send('set_transform', {
              device,
              position: {
                x: h.x + x + sign * 0.21,
                y: h.y + y - (sign ? 0.235 : 0),
                z: h.z + z - (sign ? 0.295 : 0),
              },
              orientation: { pitch: 0, yaw: 0, roll: 0 },
            })
          }
          if (steps > 1)
            await send('look_at', {
              device: 'headset',
              target: focus,
            })
          await new Promise((r) => sim.activeSession.requestAnimationFrame(() => r()))
          if (carry) {
            const world = scene.children.find((o) => Math.abs(o.scale.x - 0.062) < 0.001)
            const root = world.children.find(
              (o) =>
                o.children.length === 2 &&
                o.children[0]?.material?.transparent &&
                o.children[1]?.isGroup,
            ).children[1]
            const hand = scene.children.filter((o) => o.children[0]?.isInstancedMesh)[1]
            const matrix = world.matrix.clone()
            hand.children[0].getMatrixAt(0, matrix)
            const palm = world.position.clone().setFromMatrixPosition(matrix)
            palm.y += 0.35 * world.scale.y
            gaps.push(palm.distanceTo(root.getWorldPosition(world.position.clone())))
          }
        }
        return gaps
      },
      { target, prev, h, steps, focus },
    )
    if (gaps.length) {
      console.log(
        '掌心跟随偏差 mm',
        gaps.map((n) => Math.round(n * 1000)),
      )
      assert(Math.max(...gaps) < 0.02, '移动中栗子没有贴合掌心')
    }
    prev = target
    await pause(220)
  }
  await walk(prev, 1)
  await pinch()
  await page.waitForFunction(() =>
    scene.children.some((o) => o.visible && Math.abs(o.scale.x - 0.062) < 0.001),
  )
  const inspect = () =>
    page.evaluate(() => {
      const world = scene.children.find((o) => Math.abs(o.scale.x - 0.062) < 0.001)
      const menu = scene.getObjectByName('care-panel')
      const camera = renderer.xr.getCamera().cameras[0]
      const vec = () => world.position.clone().set(0, 0, 0)
      const eye = camera.getWorldPosition(vec())
      const buttons = [
        'feed',
        'pet',
        'hold',
        'wheel',
        'sleep',
        'end',
        'reposition',
        'carrot',
        'cabbage',
        'water',
        'music',
        'sound',
      ].map((id) => {
        const b = menu.getObjectByName(id)
        const pos = b.getWorldPosition(vec())
        const facing = b.getWorldDirection(vec()).dot(eye.clone().sub(pos).normalize())
        return { position: pos.toArray(), facing, screen: pos.project(camera).toArray() }
      })
      return {
        eye: eye.toArray(),
        anchor: world.matrixWorld.toArray(),
        panel: menu.matrixWorld.toArray(),
        status: scene
          .getObjectByName('care-status')
          .getWorldPosition(vec())
          .sub(scene.getObjectByName('platform').getWorldPosition(vec()))
          .toArray(),
        offset: menu.position
          .clone()
          .sub(scene.getObjectByName('platform').getWorldPosition(vec()))
          .toArray(),
        buttons,
        mode: document.body.dataset.action,
        auto: document.body.dataset.activity === 'auto',
      }
    })
  const checkMenu = (report) => {
    console.log('文字相对活动台中心的偏移（米）', report.status)
    const [sx, sy, sz] = report.status
    assert(Math.hypot(sx, sz) < 0.001 && Math.abs(sy - 0.62) < 0.003, '文字未在平台正上方五个站高')
    const [dx, dy, dz] = report.offset
    console.log('菜单相对活动台中心的偏移（米）', report.offset)
    assert(
      Math.hypot(dx, dz) < 0.001 && Math.abs(dy - 1.24) < 0.003,
      '菜单未位于台面中心正上方十个站高',
    )
    assert(
      report.buttons.every((b) => b.facing > 0.9),
      '菜单应朝向放置者',
    )
  }
  const start = await inspect()
  checkMenu(start)
  await page.waitForSelector('body[data-phase="left"]', { timeout: 7000 })
  await page.waitForSelector('body[data-phase="right"]', { timeout: 7000 })
  await page.waitForSelector('body[data-phase="up"]', { timeout: 7000 })
  await page.waitForSelector('body[data-phase=""]', { timeout: 7000 })
  console.log('放置后踮脚、左顾、右盼、仰望和落脚通过')
  const lookUp = async (report, name) => {
    const [x, y, z] = report.panel.slice(12, 15)
    await remote('look_at', { device: 'headset', target: { x: h.x + x, y: h.y + y, z: h.z + z } })
    await pause(420)
    const looking = await inspect()
    assert.deepEqual(looking.panel, report.panel)
    assert(
      looking.buttons.every((b) => b.screen.every((n) => Math.abs(n) < 1)),
      '抬头时菜单按钮应全部在画面中',
    )
    await page.screenshot({ path: 'test-output/move-menu-' + name + '.png' })
    await remote('look_at', {
      device: 'headset',
      target: { x: h.x + x, y: h.y + y - 0.86, z: h.z + z },
    })
    await pause(280)
    await page.screenshot({ path: 'test-output/move-both-' + name + '.png' })
  }
  await lookUp(start, 'up')
  await remote('look_at', { device: 'headset', target: focus })
  console.log('头显初始位置', h, '相机', start.eye, '放置点', start.anchor.slice(12, 15))
  const frames = []
  const aim = async (index, action, name) => {
    const { buttons } = await inspect()
    const [x, y, z] = buttons[index].position
    const target = { x: x + h.x, y: y + h.y, z: z + h.z }
    const device = 'hand-right'
    // 手在身体前方，沿实际控制栏位置瞄准；俯身时也抬起手。
    const [dx, dy, dz] = prev
    const position = { x: h.x + dx * 0.7 + 0.112, y: h.y + dy * 0.68 - 0.11, z: h.z + dz - 0.16 }
    await remote('set_transform', { device, position })
    await remote('look_at', { device, target })
    await pause(320)
    await page.screenshot({ path: 'test-output/move-aim-' + name + '.png' })
    await pinch()
    await state(action)
    console.log(name, '捏合命中', action)
  }
  const photo = async (name) => {
    const report = await inspect()
    const rel = report.eye.map((n, j) => n - start.eye[j])
    const min = Math.min(...report.buttons.map((b) => b.facing))
    const extent = Math.max(...report.buttons.flatMap((b) => b.screen.slice(0, 2).map(Math.abs)))
    console.log(
      name,
      rel.map((n) => n.toFixed(2)).join(' '),
      '菜单最小朝向',
      min.toFixed(2),
      '屏幕范围',
      extent.toFixed(2),
      report.mode,
    )
    assert(Math.abs(report.status[1] - 0.62) < 0.003, '文字高度变化')
    assert.deepEqual(report.panel, start.panel, '悬浮面板随头显漂移')
    assert.deepEqual(report.anchor, start.anchor, '小屋在移动时漂移')
    assert(
      rel.every((n, j) => Math.abs(n - prev[j]) < 0.045),
      '相机没有跟随模拟头显',
    )
    frames.push({ name, min, extent })
    await page.screenshot({ path: 'test-output/move-' + name + '.png' })
    return report
  }
  for (const [id, xyz] of [
    ['stand', [0, 0, 0]],
    ['forward', [0, 0, -0.265]],
    ['back', [0, 0, 0.38]],
    ['left', [-0.43, 0, 0]],
    ['right', [0.43, 0, 0]],
    ['low', [0, -0.17, -0.1]],
    ['squat', [0, -0.55, -0.08]],
    ['deep', [0, -0.72, -0.13]],
    ['up', [0, 0, 0]],
  ]) {
    await walk(xyz, id === 'up' ? 22 : 8)
    const report = await photo(id)
    if (id === 'forward') {
      await page.waitForSelector('body[data-phase="left"]', { timeout: 6500 })
      await page.screenshot({ path: 'test-output/move-lookout.png' })
      console.log('头显向前靠近再次触发观望')
      const [x, y, z] = report.buttons[1].position
      await remote('set_transform', {
        device: 'hand-right',
        anchor: 'index-tip',
        position: { x: x + h.x, y: y + h.y, z: z + h.z },
      })
      await state('pet')
      console.log('靠近后食指触碰菜单通过')
    }
    if (id === 'back') {
      await remote('look_at', {
        device: 'headset',
        target: { x: h.x, y: h.y + 0.33, z: h.z - 0.667 },
      })
      await pause(300)
      await page.screenshot({ path: 'test-output/move-overview.png' })
      await aim(0, 'feed', id)
    }
    if (id === 'left') await aim(4, 'sleep', id)
    if (id === 'right') await aim(4, 'idle', id)
    if (id === 'squat') {
      await aim(2, 'hold', id)
      await pose('open')
      await page.waitForSelector('body[data-phase="floor"]', { timeout: 8000 })
      await pause(600)
      assert.equal(await page.getAttribute('body', 'data-phase'), 'floor', '手在垫子下方时应等待')
      await remote('set_transform', {
        device: 'hand-right',
        anchor: 'grip',
        position: { x: h.x + 0.1, y: h.y - 0.116, z: h.z - 0.368 },
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      })
      await page.waitForSelector('body[data-phase="palm"]', { timeout: 10000 })
      await pause(550)
    }
    if (id === 'deep' || id === 'up') assert.equal(report.mode, 'hold', '移动中栗子意外掉落')
  }
  await pinch()
  await state('idle')
  console.log('深蹲和起身过程中保持捧起，站立后放回通过')
  const last = await inspect()
  const [x, y, z] = last.buttons[5].position
  const finger = (offset) =>
    remote('set_transform', {
      device: 'hand-right',
      anchor: 'index-tip',
      position: { x: x + h.x, y: y + h.y, z: z + h.z + offset },
    })
  await finger(0.055)
  await pause(160)
  await finger(0)
  await pause(135)
  await finger(-0.055)
  await pause(400)
  assert(await page.evaluate(() => !!sim.activeSession), '经过退出按钮时误退出')
  console.log('指尖短暂扫过退出按钮未误退出')
  // 从站姿低头放到偏右的模拟桌面，再蹲到接近桌面的高度。
  await aim(6, 'idle', 'reposition')
  const placed = () =>
    page.evaluate(() =>
      scene.children.some((o) => o.visible && Math.abs(o.scale.x - 0.062) < 0.001),
    )
  assert.equal(await placed(), false)
  await remote('look_at', {
    device: 'headset',
    target: { x: h.x + 0.21, y: h.y - 0.64, z: h.z - 0.51 },
  })
  await pause(400)
  await pinch()
  assert.equal(await placed(), true)
  const desk = await inspect()
  checkMenu(desk)
  assert.notDeepEqual(start.panel, desk.panel)
  start.panel = desk.panel
  start.anchor = desk.anchor
  await lookUp(desk, 'desk')
  const [ax, ay, az] = desk.anchor.slice(12, 15)
  assert(ay < -0.6 && ax > 0.1, '低头放置未随视线变化')
  focus = { x: h.x + ax, y: h.y + ay + 0.086, z: h.z + az }
  await photo('desk')
  await walk([-0.12, ay + 0.115, 0.075], 16)
  const low = await photo('desk-low')
  assert(low.mode === 'idle' || low.auto, '下蹲时手指经过菜单导致误触')
  await aim(0, 'feed', 'desk-low')
  await walk([0, 0, 0], 16)
  await photo('desk-up')
  assert.deepEqual(errors, [])
  assert(frames.length >= 12)
  console.log('转头、位移和下蹲时面板空间矩阵固定')
  await page.evaluate(() => sim.activeSession.end())
  await page.waitForSelector('body:not(.immersive)')
} finally {
  await browser.close()
  if (server) await server.close()
}
