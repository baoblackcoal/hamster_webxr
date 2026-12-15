import { launchChrome } from './chrome.mjs'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { port: 4214, strictPort: true },
  optimizeDeps: {
    include: ['three', 'three/addons/geometries/RoundedBoxGeometry.js'],
  },
})
await server.listen()
const browser = await launchChrome()
try {
  const page = await browser.newPage({
    viewport: { width: 1254, height: 675 },
  })
  page.on('pageerror', (e) => console.log(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.route('**/portrait.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta charset="utf-8"><style>
 body{margin:0;display:grid;grid-template-columns:1fr 1fr;background:#ffefdd;color:#65361f;font:bold 21px/48px "Microsoft Yahei";text-align:center}
 #ref{background:url(/design/lizi-concepts/lizi-cheeks.png) right bottom/200% 200%}
 canvas{background:linear-gradient(#ecb993,#ffdcbf);box-sizing:border-box;display:block}
 </style><div>参考图 D · 藏满瓜子</div><div>Three.js · 正面渲染</div><div id="ref"></div><canvas></canvas><script type=module src="/tests/portrait.js"></script>`,
    }),
  )
  await page.goto('http://localhost:4214/portrait.html')
  await page.waitForFunction(() => window.shot)
  const shot = async (view) => {
    const result = await page.evaluate((view) => window.shot(view), view)
    await page.screenshot({
      path: 'test-output/d-' + view + '.png',
      ...(view === 'front' ? {} : { clip: { x: 627, y: 48, width: 627, height: 627 } }),
    })
    return result
  }
  const metrics = await shot('front')
  console.log(metrics)
  const ratios = await page.evaluate(() => window.shot({ age: 0.66 }))
  console.log('C 组正面踮脚比例', ratios)
  const board = await browser.newPage({
    viewport: { width: 1254, height: 711 },
  })
  const frames = await page.evaluate(() =>
    [0.66, 1.36, 2.48, 3.5].map((age) => {
      window.shot({ age })
      return document.querySelector('canvas').toDataURL()
    }),
  )
  await board.setContent(`<style>
  body{margin:0;background:#fff0db;color:#6d402c;text-align:center;font:bold 20px/42px "Microsoft Yahei"}
  div{display:flex; height:313.5px;background:linear-gradient(#ecb993,#ffdcbf)}
  img{width:25%;border-right:1px solid #ffedd4;box-sizing:border-box}
  </style>C 组 · 动作参考<div id="ref"></div>Three.js · 踮脚合爪　／　向左听　／　向右听　／　抬头看人<div>${frames.map((src) => '<img src="' + src + '">').join('')}</div>`)
  const ref = await page.evaluate(
    () => new URL('/design/lizi-concepts/lookout.png', location.href).href,
  )
  await board.evaluate(async (url) => {
    const row = document.querySelector('#ref')
    row.style.overflow = 'hidden'
    const img = document.createElement('img')
    img.style = 'width:100%;height:400%;transform:translateY(-50%);border:0'
    img.src = url
    row.append(img)
    await Promise.all([...document.images].map((frame) => frame.decode()))
  }, ref)
  await board.screenshot({ path: 'test-output/lookout-comparison.png' })
  await board.close()
  for (const view of [
    'side',
    'paws',
    'feet',
    'idle',
    'half',
    'back',
    'rest',
    'nap',
    'run',
    'emptyNap',
  ]) {
    const { clearance } = await shot(view)
    console.log(view, '下颌最低点', clearance.toFixed(3))
    assert(clearance >= 0)
  }
  const widths = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    document.body.replaceChildren()
    return Array.from({ length: 4 }, (_, i) => {
      const { face } = window.shot(i)
      const block = document.createElement('div')
      block.textContent = ['刚开始吃', '藏了 1 颗', '藏了 2 颗', '藏满 3 颗'][i]
      const image = document.createElement('img')
      image.src = canvas.toDataURL()
      image.style = 'display:block;width:627px;background:linear-gradient(#ecb993,#ffdcbf)'
      block.append(image)
      document.body.append(block)
      return face
    })
  })
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
  await page.screenshot({ path: 'test-output/d-sequence.png', fullPage: true })
  console.log('四档脸宽', widths)
  assert(widths.every((w, i) => i === 0 || w > widths[i - 1]))
  if (!process.argv.includes('--inspect')) {
    // C 组第一格从趾尖到呆毛约 284 像素，空囊脸宽约 132，头高约 120。
    assert(Math.abs(ratios.faceRatio - 132 / 284) < 0.025, 'C 组脸宽占比')
    assert(Math.abs(ratios.heightRatio - 120 / 284) < 0.025, 'C 组头高占比')
    assert(Math.abs(ratios.bodyRatio - ratios.faceRatio) < 0.035, '脸与躯干最宽处应接近')
    assert.equal(metrics.claws, 18)
    for (const [id, ref] of Object.entries({
      // 满囊形状保留 D 档，整体头部按 C 组缩放。
      face: 551 * 0.78,
      body: 278,
      eyes: 152 * 0.78,
      ears: 221 * 0.78,
      feet: 149,
      seed: 51,
    })) {
      assert(Math.abs(metrics[id] - ref) / ref < 0.1, id + ' 与参考图偏差超过 10%')
    }
  }
} finally {
  await browser.close()
  await server.close()
}
