import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await preview({ preview: { port: 4259, strictPort: true } })
const browser = await launchChrome()
const dir = 'design/vision-mr/compare'
await mkdir(dir, { recursive: true })
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 760 } })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 200))
  })
  const start = async () => {
    await p.goto('http://localhost:4259/vision_mr')
    await p.waitForSelector('#hold', { timeout: 12000 })
  }
  const state = (s) => p.waitForSelector('body' + s, { timeout: 36000 })
  const snap = async (name, wait = 1100) => {
    await p.waitForTimeout(wait)
    console.log(name, await p.getAttribute('body', 'data-phase'))
    await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
  }
  await start()
  await snap('wide')
  await p.click('#wave')
  await snap('wave', 1500)
  await snap('eyes', 600)
  await p.click('#pet')
  await state('[data-action=pet]')
  await snap('pet', 2340)
  await p.click('#hold')
  await state('[data-phase=palm]')
  await snap('hold', 1700)
  await p.click('#feed')
  await state('[data-food=feed]')
  await snap('feed', 1120)
  await state('[data-stored="1"]')
  await p.click('#sleep')
  await state('[data-sleeping=yes]')
  await snap('sleep', 1650)
  await start()
  await p.click('#wheel')
  await snap('wheel', 3500)
  await p.click('#sleep')
  await state('[data-phase=nest]')
  await snap('nest', 1500)
  await p.setViewportSize({ width: 390, height: 844 })
  await start()
  await snap('mobile')
  assert.deepEqual(errors, [])
  const file = async (path) =>
    'data:image/' +
    (path.endsWith('.jpg') ? 'jpeg' : 'png') +
    ';base64,' +
    (await readFile(path)).toString('base64')
  const after = await file(dir + '/sleep.jpg'),
    before = await file('design/vision-mr/vision-mr-shared.jpg')
  const ref = await file('design/vision-mr/b-fireflies.png')
  let html =
    '<meta charset="utf-8"/><style>body{background:#122825;color:#f1ffed;font:18px sans-serif;margin:24px}section{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}article{aspect-ratio:1.5;overflow:hidden;background-size:400% 400%;border-radius:8px}img{width:100%;height:100%;object-fit:cover}h3{font-size:16px;color:#d8e8e2;margin:10px 0}</style><h2>微光花园 · 掌心哄睡对照</h2><section><h3>修改前</h3><h3>方案 B · 第 15 格</h3><h3>修改后</h3><article><img src="' +
    before +
    '"></article><article style="background-image:url(' +
    ref +
    ');background-position:66.6667% 100%"></article><article><img src="' +
    after +
    '"></article></section><h2>实测画面</h2><section>'
  for (const name of ['wide', 'wave', 'eyes', 'pet', 'hold', 'feed', 'wheel', 'sleep', 'nest'])
    html += '<article><img src="' + (await file(dir + '/' + name + '.jpg')) + '"></article>'
  await p.setViewportSize({ width: 1536, height: 1500 })
  await p.goto('about:blank')
  await p.setContent(html + '</section>')
  await p.screenshot({ path: dir + '/report.jpg', quality: 95, fullPage: true })
} finally {
  await browser.close()
  await server.close()
}
