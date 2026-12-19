import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4259, strictPort: true } })
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1120, height: 760 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.stack)
})
const shot = (id) => page.screenshot({ path: 'test-output/defense-' + id + '.jpg', quality: 94 })
try {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) {
        window.scene = detail
        detail.onBeforeRender = (_, __, camera) => {
          if (camera.name !== 'eye-view') window.lens = camera
        }
      }
    })
  })
  await page.route('**/api/vision', (r) => r.abort())
  await page.goto(new URL('/vision_mr', process.env.SITE || 'http://localhost:4259/').href)
  await page.waitForSelector('#pet')
  await page.waitForSelector('body[data-host=true]')
  if (await page.isEnabled('#timer-toggle')) await page.click('#timer-toggle')
  await page.click('#pet')
  await page.waitForFunction(() => scene.getObjectByName('keeper-arm').rotation.z > 0.47)
  await shot('touch')
  const readGap = () =>
    page.evaluate(() => {
      const finger = scene.getObjectByName('stroking-finger').children[0]
      const face = scene.getObjectByName('mochi-head')
      const p = face.position.clone()
      let min = Infinity
      const points = finger.geometry.attributes.position
      for (let i = 0; i < points.count; i++) {
        face.worldToLocal(finger.localToWorld(p.fromBufferAttribute(points, i)))
        min = Math.min(min, Math.hypot(p.x, p.y - 0.074, p.z))
      }
      return min
    })
  const gap = await readGap()
  console.log('抚摸时手指最近点到头心的距离', gap)
  assert(gap > 0.55 && gap < 0.87)
  const press = (n) =>
    page.evaluate((n) => {
      for (let i = 0; i < n; i++) document.querySelector('#pet').click()
    }, n)
  await press(4)
  await page.waitForSelector('body[data-phase=back]')
  await press(3)
  await page.waitForSelector('body[data-phase=scratch]')
  const started = Date.now()
  await shot('warning')
  await page.waitForFunction(
    () =>
      scene.getObjectByName('warning-teeth').visible &&
      scene.getObjectByName('mouth').scale.y > 0.112,
  )
  await shot('snap')
  await press(2)
  await page.waitForTimeout(1850)
  await shot('paws')
  await page.waitForSelector('body[data-phase=dash]', { timeout: 25000 })
  console.log('浏览器实测防御持续毫秒', Date.now() - started)
  assert(Date.now() - started >= 5000)
  await page.waitForSelector('body[data-upset="0"]')
  assert.equal(await page.getAttribute('body', 'data-seeds'), '20')
  assert.equal(await page.getAttribute('body', 'data-stored'), '0')
  await page.goto(process.env.SITE || 'http://localhost:4259/')
  await page.waitForFunction(() => window.lens && scene.getObjectByName('mochi-head'))
  const [x, y] = await page.evaluate(() => {
    const face = scene.getObjectByName('mochi-head')
    const p = face.getWorldPosition(face.position.clone()).project(lens)
    return [(innerWidth * (1 + p.x)) / 2, (innerHeight * (1 - p.y)) / 2]
  })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 50, y - 50, { steps: 4 })
  await page.waitForSelector('body[data-action=carry]', { timeout: 4500 })
  await page.waitForTimeout(500)
  await shot('carry')
  const held = await readGap()
  console.log('网页抓取时手指最近点到头心的距离', held)
  assert(held > 0.55)
  assert(
    await page.evaluate(
      () =>
        scene.getObjectByName('keeper-arm').position.y <
        scene.getObjectByName('mochi-body').parent.position.y,
    ),
  )
  await page.mouse.up()
  await page.waitForSelector('body[data-action=idle]')
  await press(7)
  await page.waitForSelector('body[data-phase=scratch][data-mood=生气]')
  assert.deepEqual(errors, [])
  console.log('转身、挥爪、咬合、恢复、库存不变通过')
} catch (e) {
  console.log(await page.evaluate(() => ({ ...document.body.dataset })))
  await shot('failure')
  throw e
} finally {
  await browser.close()
  await server?.close()
}
