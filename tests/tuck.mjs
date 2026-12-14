import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launchChrome } from './chrome.mjs'
import { mkdir } from 'node:fs/promises'

const browser = await launchChrome()
const out = 'test-output/tuck'
await mkdir(out, { recursive: true })
const rows = []
async function check(side, baseline = false) {
  const base = baseline ? process.env.BEFORE : null
  const url = baseline ? null : process.env.SITE
  const server = url
    ? null
    : await preview({
        build: { outDir: base || 'dist' },
        preview: { port: 4219, strictPort: true },
      })
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const id = baseline ? 'before' : side < 0 ? 'left' : 'right'
  const frames = []
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    // 仅替换浏览器帧时钟，实际拖放、动作更新、Three.js 绘制均走应用自己的代码。
    await page.addInitScript(() => {
      const queue = []
      let time = 0
      window.requestAnimationFrame = (cb) => queue.push(cb)
      window.advance = (ms) => {
        while (ms > 0) {
          const dt = Math.min(ms, 80)
          time += dt
          ms -= dt
          for (const callback of queue.splice(0)) callback(time)
        }
      }
      window.__THREE_DEVTOOLS__ = new EventTarget()
      __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
        if (o.isScene) {
          window.scene = o
          o.onBeforeRender = (_, __, cam) => (window.camera = cam)
        }
      })
    })
    await page.goto(url || 'http://localhost:4219/')
    await page.evaluate(() => advance(240))
    const points = await page.evaluate((sign) => {
      const mouth = scene.getObjectByName('mouth'),
        seed = scene.getObjectByName('seed-17')
      function project(pos) {
        pos.project(camera)
        return [((1 + pos.x) * innerWidth) / 2, ((1 - pos.y) * innerHeight) / 2]
      }
      return [
        project(seed.getWorldPosition(seed.position.clone())),
        project(mouth.parent.localToWorld(mouth.position.clone().setX(0.29 * sign))),
      ]
    }, side)
    await page.mouse.move(...points[0])
    await page.mouse.down()
    await page.mouse.move(...points[1], { steps: 7 })
    await page.mouse.up()
    assert.equal(await page.getAttribute('body', 'data-action'), 'feed')
    let previous = 0
    for (const ms of [300, 800, 1250, 1590, 1750, 1920, 2070, 2150, 2310, 2440, 2700]) {
      const sample = await page.evaluate((delta) => {
        advance(delta)
        const head = scene.getObjectByName('mochi-head')
        const seed = head.parent.parent.getObjectByName('seed-shell')
        let visible = true
        seed.traverseAncestors((o) => (visible &&= o.visible))
        const local = head.parent.worldToLocal(seed.getWorldPosition(seed.position.clone()))
        return {
          loads: head.morphTargetInfluences,
          visible,
          x: local.x,
          stored: document.body.dataset.stored,
        }
      }, ms - previous)
      previous = ms
      if (!baseline) {
        const active = side === -1 ? 0 : 1
        assert.equal(sample.loads[1 - active], 0, '另一侧颊囊不应变化')
        if (ms < 2120) {
          assert(sample.visible)
          assert.deepEqual(sample.loads, [0, 0], '瓜子尚在爪间就开始鼓腮')
          assert.equal(sample.stored, '0')
          if (ms === 2070) assert(sample.x * side > 0.025, '瓜子没有进入选中的嘴角')
        } else {
          assert(!sample.visible)
          assert.equal(sample.stored, '1')
          if (ms === 2310) assert(sample.loads[active] > 0 && sample.loads[active] < 2 / 3)
          if (ms === 2700) assert.equal(sample.loads[active], 2 / 3)
        }
      }
      if ([1590, 1920, 2700].includes(ms)) {
        const png = await page.screenshot({
          clip: { x: 503, y: 245, width: 360, height: 326 },
          path: out + '/' + id + '-' + ms + '.png',
        })
        frames.push('data:image/png;base64,' + png.toString('base64'))
        console.log(id, ms, sample.loads, '瓜子可见', sample.visible)
      }
    }
    if (!baseline) {
      // 在第二颗刚要入嘴和已经入嘴这两个时刻切换动作，检查两侧库存。
      const interrupted = await page.evaluate(
        (delay) => {
          document.querySelector('#feed').click()
          advance(1620 + delay)
          document.querySelector('#pet').click()
          advance(1100)
          return {
            action: document.body.dataset.action,
            loads: scene.getObjectByName('mochi-head').morphTargetInfluences,
          }
        },
        side < 0 ? 2000 : 2230,
      )
      console.log(side < 0 ? '入嘴前打断' : '入嘴后打断', interrupted)
      assert.equal(interrupted.action, 'pet')
      assert.deepEqual(interrupted.loads, side < 0 ? [2 / 3, 0] : [1, 2 / 3])
    }
    assert.deepEqual(errors, [])
    rows.push({ label: baseline ? '修改前' : side < 0 ? '现在 · 左侧' : '现在 · 右侧', frames })
  } finally {
    await page.close()
    await server?.close()
  }
}
try {
  if (process.env.BEFORE) await check(-1, true)
  await check(-1)
  await check(1)
  const board = await browser.newPage({ viewport: { width: 1208, height: 48 + rows.length * 334 } })
  await board.setContent(
    `<!doctype html><meta charset="utf-8"><style>
 body{margin:0;display:grid;grid-template-columns:112px repeat(3,360px);gap:8px 4px;background:#fff1dd;color:#71371d;font: bold 18px/40px "Microsoft YaHei";text-align:center}
 strong{align-self:center;font-size:16px}
 </style><div></div><div>嗑瓜子</div><div>送进嘴角</div><div>藏好以后</div>` +
      rows
        .map(
          (r) =>
            '<strong>' +
            r.label +
            '</strong>' +
            r.frames.map((src) => '<img src="' + src + '">').join(''),
        )
        .join(''),
  )
  await board.screenshot({ path: out + '/comparison.png' })
  await board.close()
} finally {
  await browser.close()
}
