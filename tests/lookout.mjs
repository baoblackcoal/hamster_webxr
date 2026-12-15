import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4221, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  // 固定帧时钟，采样实际页面的足底高度、耳朵倾斜、双爪间距与转头方向。
  await page.addInitScript(() => {
    const queue = []
    let time = 0
    window.requestAnimationFrame = (fn) => queue.push(fn)
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.scene = detail
    })
    window.sample = (ms) => {
      while (ms > 0) {
        const dt = Math.min(ms, 85)
        time += dt
        ms -= dt
        for (const fn of queue.splice(0)) fn(time)
      }
      const head = scene.getObjectByName('mochi-head').parent
      const paws = scene.getObjectsByProperty('name', 'paw')
      const feet = scene.getObjectsByProperty('name', 'foot')
      const sole = feet.map((foot) => {
        let min = Infinity
        const point = foot.position.clone()
        foot.traverse((o) => {
          if (o.isMesh)
            for (let i = 0; i < o.geometry.attributes.position.count; i++) {
              min = Math.min(min, o.getVertexPosition(i, point).applyMatrix4(o.matrixWorld).y)
            }
        })
        return min - scene.getObjectByName('plaid').position.y
      })
      return {
        phase: document.body.dataset.phase,
        rise: head.position.y,
        turn: head.rotation.y,
        tilt: head.rotation.z,
        gaze: head.rotation.x,
        span: paws[0].position.distanceTo(paws[1].position),
        heel: scene.getObjectByName('heel').rotation.x,
        sole,
      }
    }
  })
  await page.goto(process.env.SITE || 'http://localhost:4221/')
  const sample = (ms) => page.evaluate((ms) => window.sample(ms), ms)
  const shots = []
  for (const [phase, ms] of [
    ['rise', 660],
    ['left', 700],
    ['right', 1120],
    ['up', 1020],
    ['', 900],
  ]) {
    const shot = await sample(ms)
    shots.push(shot)
    console.log(shot)
    assert.equal(shot.phase, phase)
    assert(shot.sole.every((y) => Math.abs(y) < 0.001))
    if (phase) {
      assert(shot.rise > 1.67 && shot.heel > 1 && shot.span < 0.17)
      await page.screenshot({
        path: 'test-output/lookout-' + phase + '.jpg',
        quality: 95,
      })
    }
  }
  const [, left, right, up, rest] = shots
  assert(left.turn < -0.15 && right.turn > 0.15)
  assert(left.tilt > 0.32 && right.tilt < -0.32)
  assert(up.gaze < -0.35 && rest.rise < 1.42 && rest.heel === 0)
  await sample(730)
  await page.mouse.move(90, 360)
  await page.mouse.move(682, 348)
  assert.equal((await sample(600)).phase, 'rise')
  await page.keyboard.press('1')
  assert.equal((await sample(400)).heel, 0)
  assert.equal(await page.getAttribute('body', 'data-action'), 'feed')
  assert.deepEqual(errors, [])
  console.log('C 组四拍、趾尖着地、再次靠近和中途喂食通过')
} finally {
  await browser.close()
  await server?.close()
}
