import { aimMenu } from './menu.mjs'
import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4203, strictPort: true } })
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const snap = (id) => page.screenshot({ path: 'test-output/nest-' + id + '.jpg', quality: 92 })
const wait = (field, id, timeout = 9500) =>
  page.waitForSelector('body[data-' + field + '="' + id + '"]', { timeout })
const pause = (ms) => page.waitForTimeout(ms)
try {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) window.scene = o
    })
  })
  await page.goto(process.env.SITE || 'http://localhost:4203/')
  await wait('action', 'idle')
  await page.mouse.move(680, 380)
  await page.mouse.down()
  await page.mouse.move(880, 258, { steps: 6 })
  await wait('action', 'carry')
  await page.mouse.move(1140, 362, { steps: 10 })
  await wait('phase', 'door')
  await page.mouse.up()
  await wait('phase', 'nest')
  await pause(720)
  await snap('web')
  const checkBed = async () => {
    const inside = await page.evaluate(() => {
      const home = scene.getObjectByName('cottage')
      const root = scene.getObjectByName('mouth').parent.parent
      const pos = home.worldToLocal(root.getWorldPosition(home.position.clone()))
      return pos.toArray()
    })
    console.log('栗子在屋内的位置', inside)
    assert(
      Math.abs(inside[0]) < 0.12 &&
        inside[1] > 0.2 &&
        inside[1] < 0.55 &&
        Math.abs(inside[2]) < 0.35,
    )
  }
  await checkBed()
  await page.click('#sleep')
  await wait('phase', 'leaving')
  await wait('action', 'idle')
  console.log('网页拖动、棉花窝睡眠、出门通过')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession)
  const remote = (m, a) => page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [m, a])
  const { position: h } = await remote('get_transform', { device: 'headset' })
  const device = 'hand-right'
  const pose = (poseId) => remote('set_hand_pose', { device, poseId })
  const move = async ([x, y, z], anchor = 'index-tip') =>
    remote('set_transform', {
      device,
      position: { x: x + h.x, y: y + h.y, z: z + h.z },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
      anchor,
    })
  const pos = (name, x = 0, y = 0, z = 0) =>
    page.evaluate(
      ([name, x, y, z]) => {
        const obj = scene.getObjectByName(name)
        return obj.localToWorld(obj.position.clone().set(x, y, z)).toArray()
      },
      [name, x, y, z],
    )
  const matrix = () =>
    page.evaluate(() => scene.getObjectByName('care-panel').matrixWorld.toArray())
  await pose('point')
  await move([0.21, -0.16, -0.36])
  await pause(400)
  await remote('select', { device })
  await page.waitForFunction(() => scene.getObjectByName('care-panel').visible)
  await pause(480)
  const pointMenu = aimMenu(page, remote, h)
  const original = await matrix()
  await pointMenu('panel-grip', device, true)
  await pause(350)
  await pose('pinch')
  await pause(260)
  await remote('set_transform', {
    device,
    anchor: 'target-ray',
    position: { x: h.x + 0.06, y: h.y - 0.08, z: h.z - 0.26 },
  })
  await pause(250)
  await snap('ray-drag')
  await pose('point')
  await pause(320)
  const init = await matrix()
  assert(
    Math.abs(init[12] - original[12] + 0.1) < 0.02 &&
      Math.abs(init[13] - original[13] + 0.14) < 0.02,
    '高处菜单射线拖动',
  )
  console.log('从远处捏住高处菜单并往下拖动通过')
  const grip = await pos('panel-grip')
  await move(grip)
  await pause(220)
  await pose('pinch')
  await move(grip)
  await pause(320)
  const shift = [0.135, -0.09, 0.096]
  await move(grip.map((n, i) => n + shift[i]))
  await pause(330)
  const final = await matrix()
  await snap('drag')
  console.log(
    '面板移动量',
    final.slice(12, 15).map((n, i) => n - init[i + 12]),
  )
  for (let i = 0; i < 3; i++)
    assert(Math.abs(final[i + 12] - init[i + 12] - shift[i]) < 0.024, '菜单捏合拖动')
  await pose('point')
  await pause(310)
  await move([0.2, -0.12, -0.31])
  await remote('look_at', {
    device: 'headset',
    target: { x: h.x + 0.3, y: h.y - 0.24, z: h.z - 0.7 },
  })
  await pause(530)
  assert.deepEqual(await matrix(), final)
  await remote('set_transform', {
    device: 'headset',
    orientation: { pitch: 0, yaw: 0, roll: 0 },
    position: h,
  })
  await pause(350)
  assert.deepEqual(await matrix(), final)
  await pointMenu('music')
  await pause(360)
  await pose('pinch')
  await pause(350)
  await pose('point')
  await pause(360)
  assert.equal(await page.getAttribute('#music', 'aria-pressed'), 'false')
  console.log('菜单捏合拖动、松手、转头、移动后点选通过')
  const pet = await pos('mouth', 0, 0, 0)
  await move(pet)
  await pause(120)
  await pose('pinch')
  await move(pet)
  await wait('action', 'carry', 2000)
  await move([0.08, 0.012, -0.53])
  await pause(320)
  await snap('carry')
  await move(await pos('cottage', 0, 1.24, 1.47))
  await wait('phase', 'door', 3000)
  await snap('door')
  await pose('open')
  await pause(200)
  await move([0.23, -0.16, -0.32])
  await wait('phase', 'nest')
  await pause(450)
  await checkBed()
  await snap('xr')
  await pointMenu('sleep')
  await pause(350)
  await pose('pinch')
  await pause(350)
  await pose('open')
  await wait('action', 'idle')
  console.log('MR 抓起、放进屋内、睡醒走出通过')
  await page.evaluate(() => sim.activeSession.end())
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('failure')
  console.log(errors, await page.evaluate(() => ({ ...document.body.dataset })))
  throw e
} finally {
  await browser.close()
  await server?.close()
}
