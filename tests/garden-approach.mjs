import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { port: 4254, strictPort: true } })
const b = await launchChrome()
try {
  const page = await b.newPage({ viewport: { width: 960, height: 680 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
      if (e.detail.isScene) window.scene = e.detail
    })
  })
  await page.goto('http://localhost:4254/vision_mr')
  await page.waitForSelector('#hold')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  const cmd = (method, options) =>
    page.evaluate(([method, options]) => sim.remote.dispatch(method, options), [method, options])
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession)
  const { position: h } = await cmd('get_transform', { device: 'headset' })
  const set = (device, x, y, z) =>
    cmd('set_transform', {
      device,
      position: { x, y, z },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    })
  for (const side of ['hand-left', 'hand-right']) {
    await cmd('set_hand_pose', { device: side, poseId: 'point' })
    await set(side, h.x + (side === 'hand-left' ? -0.33 : 0.33), h.y - 0.12, h.z - 0.23)
  }
  await page.waitForTimeout(800)
  await cmd('select', { device: 'hand-right' })
  await page.waitForFunction(() => scene.getObjectByName('care-panel')?.visible)
  const head = () =>
    page.evaluate(() => {
      const eye = scene.getObjectByName('eye')
      const v = eye.getWorldPosition(eye.position.clone())
      return { x: v.x, y: v.y, z: v.z }
    })
  const target = await head()
  const test = async (id) => {
    await page.waitForSelector('body[data-focus="' + id + '"]', { timeout: 4000 })
    await page.waitForSelector('body[data-encounter^="' + id + '-"]', { timeout: 4000 })
    console.log(
      await page.getAttribute('body', 'data-encounter'),
      await page.textContent('#nearby'),
    )
  }
  await set('headset', target.x, target.y + 0.11, target.z + 0.36)
  await test('person')
  await page.screenshot({ path: 'test-output/vision-mr-approach.jpg' })
  await set('headset', h.x, h.y, h.z)
  await page.waitForTimeout(1600)
  const device = 'hand-right'
  const { joints } = await cmd('get_hand_state', { device, joints: 'all' })
  const tip = joints['index-finger-tip'].position
  const now = await head()
  const { position: hand } = await cmd('get_transform', { device })
  await set(
    device,
    hand.x + now.x - tip.x + 0.08,
    hand.y + now.y - tip.y,
    hand.z + now.z - tip.z + 0.056,
  )
  await test('hand')
  await page.screenshot({ path: 'test-output/vision-mr-hand-near.jpg' })
  const wave = (n) =>
    page.evaluate((n) => {
      for (let i = 0; i < n; i++) document.querySelector('#wave').click()
    }, n)
  // 网页伙伴连续招手，头显中的手停在栗子旁边。
  await wave(4)
  await page.waitForSelector('body[data-phase=back][data-mood=生气]', { timeout: 6000 })
  await page.waitForTimeout(780)
  await wave(3)
  await page.waitForSelector('body[data-phase=scratch][data-upset="2"]', { timeout: 5000 })
  const start = Date.now()
  await page.waitForFunction(() => scene.getObjectByName('warning-teeth').visible)
  await page.screenshot({ path: 'test-output/vision-mr-protest.jpg' })
  await page.waitForSelector('body[data-phase=dash]', { timeout: 22000 })
  assert(Date.now() - start >= 5000)
  await set(device, h.x + 0.33, h.y - 0.12, h.z - 0.23)
  await page.waitForSelector('body[data-upset="0"]', { timeout: 24000 })
  console.log('MR 转身、对近手挥爪、急步离开和冷静通过')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
