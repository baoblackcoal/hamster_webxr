import assert from 'node:assert/strict'
import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
const server = !process.env.SITE && (await preview({ preview: { port: 4263, strictPort: true } }))
const browser = await launchChrome()
const p = await browser.newPage({ viewport: { width: 1120, height: 760 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
await mkdir('test-output', { recursive: true })
const shot = (id) => p.screenshot({ path: 'test-output/sight-' + id + '.jpg', quality: 92 })
await p.addInitScript(() => {
  window.__THREE_DEVTOOLS__ = new EventTarget()
  __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
    if (e.detail.isScene) window.scene = e.detail
  })
})
try {
  await p.goto(new URL('/vision_mr', process.env.SITE || 'http://localhost:4263').href, {
    timeout: 60000,
  })
  await p.waitForSelector('#hold')
  await p.evaluate(() => {
    window.views = []
    const scene = window.scene,
      old = scene.onAfterRender
    scene.onAfterRender = function (r, s, cam, ...extra) {
      old.call(this, r, s, cam, ...extra)
      if (cam.name !== 'hamster-view') return
      const eyes = scene.getObjectsByProperty('name', 'eye')
      const pos = eyes[0]
        .getWorldPosition(cam.position.clone())
        .lerp(eyes[1].getWorldPosition(cam.position.clone()), 0.5)
      views.push({
        err: pos.distanceTo(cam.position),
        hidden: !eyes[0].parent.visible,
        position: pos.toArray(),
        fov: cam.fov,
        zoom: cam.zoom,
        angle: cam.quaternion.toArray(),
      })
    }
  })
  await p.waitForTimeout(1300)
  await shot('start')
  await p.click('#perspective')
  await p.waitForFunction(() => window.views.length >= 5)
  await p.waitForTimeout(800)
  await shot('first')
  await p.mouse.move(520, 475)
  await p.mouse.down()
  await p.mouse.move(950, 465, { steps: 12 })
  await p.mouse.up()
  await p.mouse.wheel(0, -175)
  await p.waitForTimeout(480)
  await shot('turn')
  assert(await p.evaluate(() => views.at(-1).zoom > 1))
  await p.click('#reset')
  await p.waitForTimeout(600)
  await p.click('#feed')
  await p.waitForTimeout(2150)
  await shot('snack')
  const log = await p.evaluate(() => ({
    max: Math.max(...views.map((s) => s.err)),
    head: views.every((s) => s.hidden),
    motion: new Set(views.map((s) => s.position.join(','))).size,
    zoom: views.at(-1).zoom,
  }))
  console.log('双眼中点偏差及动态帧', log)
  assert(log.max < 0.0001 && log.head && log.motion > 5 && log.zoom === 1)
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [640, 360],
    [820, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(380)
    const btn = await p.locator('#perspective').boundingBox()
    const panel = await p.locator('#binoculars').boundingBox()
    assert(btn.y >= panel.y + panel.height && btn.x + btn.width <= width + 1)
    await shot(width)
  }
  await p.click('#close-eyes')
  await p.click('#perspective')
  await p.waitForFunction(() => document.body.dataset.shot !== 'first')
  assert(await p.evaluate(() => scene.getObjectByName('eye').parent.visible))
  assert(!(await p.isVisible('#binoculars')))
  await p.click('#perspective')
  await p.click('#overview')
  assert.equal(await p.getAttribute('body', 'data-view'), 'third')
  assert.deepEqual(errors, [])
  console.log('第一视角、环顾、变焦、互动、双眼独立开关、回原视角和全景通过')
} catch (e) {
  console.log(errors)
  await shot('error')
  throw e
} finally {
  await browser.close()
  if (server) await server.close()
}
