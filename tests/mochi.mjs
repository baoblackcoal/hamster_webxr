import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4211, strictPort: true } })
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
const snap = (id) => page.screenshot({ path: 'test-output/mochi-' + id + '.jpg', quality: 95 })
const pause = (ms) => page.waitForTimeout(ms)
const click = (id) => page.click('#' + id)
const wait = (key, id, timeout = 13000) =>
  page.waitForSelector('body[data-' + key + '="' + id + '"]', { timeout })
try {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) {
        window.scene = o
        o.onBeforeRender = (_, __, cam) => (window.camera = cam)
      }
      if (o.xr) window.renderer = o
    })
  })
  await page.goto(process.env.SITE || 'http://localhost:4211/')
  await wait('action', 'idle')
  await page.waitForFunction(() => window.camera)
  await pause(250)
  await snap('web')
  const dimensions = await page.evaluate(() => {
    const body = scene.getObjectByName('mochi-body'),
      head = scene.getObjectByName('mochi-head'),
      rug = scene.getObjectByName('platform')
    const { x, z } = rug.scale
    return {
      ratio: (x * z) / (3.145 ** 2 * 2 * 0.866),
      fur:
        (body.children[0].geometry.attributes.position.count +
          head.children[0].geometry.attributes.position.count) /
        3,
      morphs: head.morphTargetInfluences.length,
      draws: renderer.info.render.calls,
    }
  })
  console.log('模型与台面实测', dimensions)
  assert(Math.abs(dimensions.ratio - 2) < 1e-6)
  assert(dimensions.fur > 20000 && dimensions.morphs === 2)
  await click('overview')
  await pause(1040)
  await snap('panorama')
  const visible = () =>
    page.evaluate(() => {
      const p = scene.getObjectByName('platform')
      return Array.from({ length: 100 }, (_, i) => {
        const point = p
          .localToWorld(p.position.clone().set(Math.sin(i * 0.06283), 0, Math.cos(i * 0.06283)))
          .project(camera)
        return Math.max(Math.abs(point.x), Math.abs(point.y))
      }).reduce((x, y) => Math.max(x, y))
    })
  console.log('全景边缘投影范围', await visible())
  assert((await visible()) < 1)
  const project = (coords) =>
    page.evaluate((coords) => {
      const scenePoint = scene.position.clone().fromArray(coords).project(camera)
      return [((1 + scenePoint.x) * innerWidth) / 2, ((1 - scenePoint.y) * innerHeight) / 2]
    }, coords)
  await page.mouse.move(...(await project([3.32, 0.26, 1.27])))
  await page.mouse.down()
  await page.mouse.move(...(await project([4.93, 0, 1.83])), { steps: 8 })
  await page.mouse.up()
  const dest = await page.evaluate(() => scene.getObjectByName('pickup-carrot').position.toArray())
  console.log('摆放在扩展区域', dest)
  assert(Math.abs(dest[0] - 4.93) < 0.12)
  await page.setViewportSize({ width: 390, height: 844 })
  await pause(510)
  assert((await visible()) < 1)
  await snap('mobile-all')
  await click('overview')
  await pause(920)
  await snap('mobile')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.reload()
  await wait('action', 'idle')
  await page.mouse.wheel(0, -410)
  await pause(480)
  await snap('close')
  await page.mouse.wheel(0, 410)
  await pause(320)
  let previous = [0, 0]
  for (let n = 1; n <= 4; n++) {
    await click('feed')
    await wait('action', 'feed')
    if (n <= 3) {
      await wait('stored', String(n))
      await pause(540)
    } else
      await page.waitForFunction(
        () => document.querySelector('#caption').textContent.includes('吃得干干净净'),
        null,
        { timeout: 11000 },
      )
    await snap(n === 3 ? 'pouch' : 'pouch-' + n)
    await wait('action', 'idle')
    const m = await page.evaluate(() => scene.getObjectByName('mochi-head').morphTargetInfluences)
    console.log('吃完第', n, '颗后左右颊囊形变', m)
    const activeSide = n === 2 ? 1 : 0
    assert.equal(m[1 - activeSide], previous[1 - activeSide])
    if (n <= 3) assert(m[activeSide] > previous[activeSide])
    if (n >= 3) assert.deepEqual(m, [1, 1])
    previous = m
  }
  await click('sleep')
  await wait('phase', 'nest-snack')
  await wait('stored', '2')
  await wait('phase', 'nest')
  const m = await page.evaluate(() => scene.getObjectByName('mochi-head').morphTargetInfluences)
  assert.deepEqual(m, [2 / 3, 1])
  console.log('回窝取出一颗后', m)
  await page.reload()
  await click('reset')
  await wait('action', 'idle')
  await click('hold')
  await wait('phase', 'floor')
  await snap('floor')
  await wait('phase', 'palm')
  await pause(1200)
  await snap('palm')
  await click('sleep')
  await wait('sleeping', 'yes')
  await pause(600)
  await snap('sleep')
  assert.deepEqual(errors, [])
  console.log('方案 B、放大、全景、扩展区取放、颊囊与掌上小睡通过')
} catch (e) {
  await snap('failure')
  console.log(errors, await page.evaluate(() => ({ ...document.body.dataset })))
  throw e
} finally {
  await browser.close()
  await server?.close()
}
