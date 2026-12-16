import assert from 'node:assert/strict'
import { launchChrome } from './chrome.mjs'
import { gardenServer } from './garden-server.mjs'
import { mkdir } from 'node:fs/promises'
const site = process.env.SITE || 'http://localhost:5173/'
const mock = process.argv.includes('--failures')
const server = site.startsWith('http://localhost') && (await gardenServer())
const b = await launchChrome()
const p = await b.newPage({ viewport: { width: 1120, height: 760 } })
const errors = [],
  calls = []
p.on('pageerror', (e) => errors.push(e.message))
const prefix = mock ? 'retry' : site.startsWith('https:') ? 'public' : 'local'
await mkdir('test-output', { recursive: true })
const shot = (id) =>
  p.screenshot({ path: 'test-output/garden-' + prefix + '-' + id + '.jpg', quality: 91 })
async function visible(left = true, right = true) {
  for (const [id, toggle, open] of [
    ['drawer', 'settings', left],
    ['binoculars', 'eyes-toggle', right],
  ]) {
    assert.equal(await p.isVisible('#' + id), open, id)
    assert.equal(await p.getAttribute('#' + toggle, 'aria-expanded'), String(open))
  }
}
try {
  if (mock) {
    await p.addInitScript(() => {
      const real = performance.now.bind(performance)
      window.jump = 0
      performance.now = () => real() + window.jump
    })
    await p.route('**/api/vision', async (r) => {
      const { kind } = r.request().postDataJSON()
      calls.push(kind)
      if (calls.length === 1) return r.fulfill({ json: { goal: 'roam' } })
      if (calls.length === 2) return r.fulfill({ status: 429, json: { message: '请求已限流' } })
      return r.fulfill({ json: kind === 'slow' ? { goal: 'hungry' } : { action: 'seekSeed' } })
    })
  } else {
    p.on('response', async (r) => {
      if (!r.url().endsWith('/api/vision')) return
      const v = await r.json().catch(() => ({}))
      console.log(
        r.status(),
        r.headers()['x-garden-source'] || 'pages',
        v.model,
        v.goal || v.action,
        v.ms,
      )
      if (r.ok) calls.push(v.model)
    })
  }
  await p.goto(new URL('/vision_mr', site).href, { timeout: 60000 })
  await p.waitForSelector('#hold')
  await visible()
  if (mock) {
    const failure = (text) =>
      p.waitForFunction(
        (text) => document.querySelector('#wish').textContent.includes(text),
        text,
        { timeout: 15000 },
      )
    await failure('回复无效')
    await failure('请求限流')
    await shot('429')
    await p.evaluate(() => (window.jump += 21000))
    await p.waitForTimeout(450)
    assert.deepEqual(calls, ['slow', 'slow'])
    await p.evaluate(() => (window.jump += 10000))
  }
  await p.waitForFunction(
    () =>
      +document.body.dataset.fastOK &&
      +document.body.dataset.slowOK &&
      document.querySelector('#brain').dataset.status === '双模型',
    null,
    { timeout: 48000 },
  )
  const lines = await p.locator('#brain > *').allTextContents()
  assert.equal(lines[0], '小仓鼠AI：')
  assert.match(lines[1], /^动作：.+/)
  assert.match(lines[2], /^小任务：.+/)
  assert(!lines.join('').match(/快 \d|千问|\d+\/\d+|✓/))
  if (!mock) assert(calls.includes('decision-model') && calls.includes('qwen3.8-omni-flash'))
  else assert.deepEqual(calls.slice(0, 4), ['slow', 'slow', 'slow', 'fast'])
  const frames = () =>
    p.evaluate(() =>
      Array.from(document.querySelectorAll('#binoculars canvas'), (c) => c.toDataURL()),
    )
  const before = await frames()
  assert.equal(before.length, 2)
  assert.notEqual(...before)
  await p.mouse.click(545, 600)
  await p.keyboard.press('Escape')
  await visible()
  await p.waitForTimeout(580)
  assert.notEqual((await frames())[0], before[0])
  await shot('desktop')
  assert(await p.isVisible('#task-progress'))
  await p.click('#timer-toggle')
  await p.waitForSelector('body[data-timer=paused]')
  assert.equal(await p.textContent('#reflex'), '已暂停')
  assert(!(await p.isVisible('#task-progress')))
  await p.click('#timer-toggle')
  await p.click('#settings')
  await visible(false, true)
  await p.click('#close-eyes')
  await visible(false, false)
  await p.click('#wave')
  await visible(false, false)
  await p.click('#settings')
  await visible(true, false)
  await p.click('#eyes-toggle')
  await visible()
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [640, 360],
    [760, 720],
    [820, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(370)
    await visible()
    const a = await p.locator('#drawer').boundingBox(),
      c = await p.locator('#binoculars').boundingBox()
    assert(a.x + a.width <= c.x && c.x + c.width <= width, '面板重叠 ' + width)
    assert(
      await p.evaluate(() =>
        ['drawer', 'brain', 'pantry'].every((id) => {
          const e = document.getElementById(id)
          return e.scrollWidth <= e.clientWidth + 1
        }),
      ),
      '水平溢出 ' + width,
    )
    await shot(width)
  }
  assert.deepEqual(errors, [])
  console.log('双模型、默认展开、双眼刷新、点击场景及按 Esc 不收起、单独开关、窄屏通过')
} catch (e) {
  console.log(
    await p
      .locator('#brain')
      .textContent()
      .catch(() => null),
  )
  await shot('error')
  throw e
} finally {
  await b.close()
  if (server) await server.close()
}
