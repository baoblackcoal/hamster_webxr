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
    assert.equal(metrics.claws, 18)
    for (const [id, ref] of Object.entries({
      face: 551,
      body: 345,
      eyes: 152,
      ears: 221,
      feet: 162,
      seed: 51,
    })) {
      assert(Math.abs(metrics[id] - ref) / ref < 0.1, id + ' 与参考图偏差超过 10%')
    }
  }
} finally {
  await browser.close()
  await server.close()
}
