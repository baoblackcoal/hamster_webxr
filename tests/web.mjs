import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4192, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 740 } })
  const errors = []
  page.on('pageerror', (e) => {
    if (!errors.length) console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 250))
  })
  const snap = async (name) =>
    page.screenshot({ path: 'test-output/' + name + '.jpg', quality: 91 })
  const state = async (name) =>
    page.waitForSelector('body[data-action="' + name + '"]', { timeout: 7500 })
  const click = async (name) => page.locator('#' + name).click({ timeout: 5000 })
  const wait = (ms) => page.waitForTimeout(ms)
  await page.goto(process.env.SITE || 'http://localhost:4192/')
  await state('idle')
  if (!process.argv.includes('--xr')) {
    await click('help')
    await click('ok')
    await click('sound')
    assert.equal(await page.locator('#sound').getAttribute('title'), '开启音效')
    await click('sound')
    await click('mr')
    await click('ok')
    await page.mouse.click(550, 365)
    await state('pet')
    await page.mouse.click(860, 532)
    await state('feed')
    await page.waitForFunction(
      () => document.getElementById('caption').textContent.includes('颊囊'),
      null,
      { timeout: 12000 },
    )
    await state('idle')
    for (const action of ['hold', 'wheel', 'sleep']) {
      if (action === 'wheel') {
        // 镜头为垫子前方的小跑拉远，等它复位后再点击固定像素上的轮圈。
        await wait(1500)
        await snap('back-at-mat')
        await page.mouse.click(666, 148)
      } else if (action === 'sleep') await page.keyboard.press('5')
      else await click(action)
      await state(action)
      if (action === 'hold') await page.waitForSelector('body[data-phase="palm"]')
      if (action === 'sleep') await page.waitForSelector('body[data-phase=nest]')
      await wait(1960)
      await snap('test-' + action)
      await click(action)
      await state('idle')
    }
    await page.mouse.move(620, 350)
    await page.mouse.down()
    await page.mouse.move(755, 455, { steps: 4 })
    await page.mouse.up()
    await page.mouse.wheel(0, -150)
    await click('reset')
    await page.setViewportSize({ width: 390, height: 844 })
    await click('feed')
    await state('feed')
    await wait(2050)
    await snap('mobile-feed')
    await click('pet')
    await click('hold')
    await state('hold')
    for (const size of [
      { width: 320, height: 640 },
      { width: 844, height: 390 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(size)
      const fits = await page.evaluate(() =>
        Array.from(document.querySelectorAll('header button,nav button,#reset')).every((el) => {
          const r = el.getBoundingClientRect()
          return r.x >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
        }),
      )
      assert(fits)
    }
    console.log('网页交互及窗口尺寸检查通过')
  }
  await page.setViewportSize({ width: 1100, height: 740 })
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    const d = (window.deviceSim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }))
    d.installRuntime({ forceInstall: true })
    d.controllers.right.position.set(0, d.position.y - 0.09, -0.3)
    d.controllers.right.quaternion.set(0, 0, 0, 1)
  })
  await click('mr')
  await page.waitForFunction(() => window.deviceSim.activeSession, null, { timeout: 5000 })
  await wait(1100)
  await snap('place')
  // 对最终渲染画面做检查，防止射线只参与点选却没有显示出来。
  async function checkBeam(name, hit = false) {
    const png = await page.screenshot({ path: 'test-output/' + name + '.png' })
    const pixels = await page.evaluate(
      async ({ data, hit }) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)
        const rgba = ctx.getImageData(0, 0, image.width, image.height).data
        let count = 0
        for (let i = 0; i < rgba.length; i += 4) {
          const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]]
          if (r < 85 && g > 195 && ((b > 145 && b < 200) || b > 224)) count++
        }
        return count
      },
      { data: png.toString('base64'), hit },
    )
    if (hit) assert(pixels > 30, name + ' 未显示菜单射线')
    else assert(pixels < 15, name + ' 菜单外射线仍然可见')
    console.log(name, pixels)
  }
  const remote = (method, args) =>
    page.evaluate(([method, args]) => deviceSim.remote.dispatch(method, args), [method, args])
  // 不同版本的 IWER 分别以地面或头显初始高度为原点。
  const { position: head } = await remote('get_transform', { device: 'headset' })
  await checkBeam('controller-placement')
  await remote('set_input_mode', { mode: 'hand' })
  await remote('set_transform', {
    device: 'hand-right',
    position: { x: 0.16, y: head.y - 0.14, z: -0.31 },
    orientation: { pitch: 0, yaw: 0, roll: 0 },
  })
  await wait(350)
  await checkBeam('hand-placement')
  await remote('set_input_mode', { mode: 'controller' })
  await wait(300)
  async function select() {
    await page.evaluate(() => deviceSim.controllers.right.updateButtonValue('trigger', 1))
    await wait(260)
    await page.evaluate(() => deviceSim.controllers.right.updateButtonValue('trigger', 0))
    await wait(620)
  }
  await select()
  await snap('placed')
  await checkBeam('controller-off-panel')
  await remote('set_transform', {
    device: 'controller-right',
    position: { x: -0.313, y: head.y + 0.224, z: -0.3 },
    orientation: { pitch: 0, yaw: 0, roll: 0 },
  })
  await wait(280)
  await checkBeam('controller-hit', true)
  await remote('set_input_mode', { mode: 'hand' })
  await remote('set_transform', {
    device: 'hand-right',
    position: { x: -0.407, y: head.y + 0.175, z: -0.3 },
    orientation: { pitch: 0, yaw: 0, roll: 0 },
  })
  await wait(350)
  await checkBeam('hand-hit', true)
  await remote('select', { device: 'hand-right' })
  await state('hold')
  await wait(1150)
  await remote('set_transform', {
    device: 'hand-right',
    position: { x: 0.15, y: head.y - 0.1, z: -0.3 },
    orientation: { pitch: 0, yaw: 0, roll: 0 },
  })
  await wait(340)
  await checkBeam('hand-off-panel')
  await remote('select', { device: 'hand-right' })
  await state('idle')
  await remote('set_input_mode', { mode: 'controller' })
  await wait(350)
  await select()
  await snap('xr-pet')
  console.log('模拟控制器选中后', await page.locator('body').getAttribute('data-action'))
  await state('pet')
  // 默认视角下左上菜单的各按钮中心。
  async function aimAt(index) {
    await page.evaluate((i) => {
      const d = deviceSim
      const [x, y] = { 0: [-0.407, 0.273], 2: [-0.407, 0.175], 5: [-0.219, 0.126] }[i]
      d.controllers.right.position.set(x, d.position.y + y, -0.3)
    }, index)
    await wait(170)
    await select()
  }
  await aimAt(0)
  await state('feed')
  await aimAt(2)
  await state('hold')
  await wait(1000)
  await snap('xr-hold')
  await select()
  await state('idle')
  await aimAt(5)
  await page.waitForFunction(() => !deviceSim.activeSession, null, { timeout: 3500 })
  await state('idle')
  await wait(550)
  await snap('returned')
  await click('sleep')
  await state('sleep')
  assert.deepEqual(errors, [])
  console.log('模拟 MR 放置、互动及退出检查通过')
} finally {
  await browser.close()
  if (server) await server.close()
}
