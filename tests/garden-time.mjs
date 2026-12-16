import assert from 'node:assert/strict'
import { modelSession, durations, timeLabel } from '../src/garden/session.js'
import { launchChrome } from './chrome.mjs'
import { gardenServer } from './garden-server.mjs'
import { mkdir } from 'node:fs/promises'
assert.deepEqual(durations, [1, 3, 9, 18, 30])
const round = modelSession()
assert.equal(round.left, 180000)
for (const min of durations) {
  round.select(min)
  round.restart()
  round.advance(0, true)
  assert.equal(round.advance(10000, false), min * 60000 - 10000)
  assert.equal(round.advance(110000, true), min * 60000 - 10000)
  const next = modelSession()
  next.restore(round.save())
  next.advance(0, true)
  assert.equal(timeLabel(next.advance(min * 60000 - 10001, true)), '00:01')
  assert.equal(next.advance(min * 60000 - 10000, true), 0)
  assert.equal(next.advance(min * 60000, true), 0)
}
const site = process.env.SITE || 'http://localhost:5173/'
const real = process.argv.includes('--real')
const server = site.startsWith('http://localhost') && (await gardenServer())
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1120, height: 760 } })
const errors = [],
  requests = [],
  responses = new Set()
page.on('pageerror', (err) => errors.push(err.message))
page.on('request', (r) => {
  if (r.url().endsWith('/api/vision')) requests.push(r.postDataJSON().kind)
})
page.on('response', async (r) => {
  if (r.url().endsWith('/api/vision') && r.ok())
    responses.add((await r.json().catch(() => ({}))).model)
})
const time = async () => {
  const [m, s] = (await page.textContent('#time-left')).split(':').map(Number)
  return m * 60 + s
}
const state = (value, timeout = 6000) =>
  page.waitForSelector('body[data-timer=' + value + ']', { timeout })
const choose = (n) => page.selectOption('#model-duration', String(n))
const jump = (ms) =>
  page.evaluate(async (ms) => {
    window.shift += ms
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  }, ms)
const shot = (s) => page.screenshot({ path: 'test-output/timer-' + s + '.jpg', quality: 93 })
try {
  await mkdir('test-output', { recursive: true })
  if (!real) {
    await page.addInitScript(() => {
      const now = performance.now.bind(performance)
      window.shift = 0
      performance.now = () => now() + window.shift
    })
    await page.route('**/api/vision', (r) =>
      r.fulfill({
        json:
          r.request().postDataJSON().kind === 'slow' ? { goal: 'hungry' } : { action: 'seekSeed' },
      }),
    )
  }
  await page.goto(new URL('/vision_mr', site).href, { timeout: 60000 })
  await state('running', 30000)
  const start = Date.now()
  assert.equal(await page.inputValue('#model-duration'), '3')
  assert.deepEqual(
    await page.locator('#model-duration option').evaluateAll((nodes) => nodes.map((n) => +n.value)),
    durations,
  )
  assert((await time()) <= 180 && (await time()) > 165)
  await page.waitForFunction(
    () => +document.body.dataset.fastOK && +document.body.dataset.slowOK,
    null,
    { timeout: 40000 },
  )
  await shot(real ? 'live' : 'default')
  if (real) {
    await choose(1)
    assert((await time()) <= 60)
    await state('ended', 68000)
    const seconds = (Date.now() - start) / 1000
    assert(seconds >= 54 && seconds < 64, String(seconds))
    assert(responses.has('decision-model') && responses.has('qwen3.8-omni-flash'))
    console.log('实测结束时间', seconds, '秒，快慢模型请求', requests.length, '次')
  } else {
    await page.click('#timer-toggle')
    await state('paused')
    const frozen = await time()
    await jump(120000)
    assert.equal(await time(), frozen)
    for (const n of durations) {
      await choose(n)
      assert.equal(await time(), frozen - 180 + n * 60)
    }
    await page.click('#brain')
    await state('running')
    await jump(1750000)
    assert((await time()) > 30 && (await time()) <= 50)
    await choose(9)
    await state('ended')
    await page.click('#timer-toggle')
    await state('running')
    assert((await time()) >= 538)
    await choose(1)
    await jump(61000)
    await state('ended')
  }
  assert.equal(await time(), 0)
  const count = requests.length
  await shot('ended')
  await page.click('#wave')
  if (real) await page.waitForTimeout(8500)
  else await jump(90000)
  assert.equal(requests.length, count)
  await page.click('#timer-toggle')
  await state('running')
  assert((await time()) >= 58)
  await page.waitForFunction(
    (n) => +document.body.dataset.fastCalls + +document.body.dataset.slowCalls > 0,
    null,
    { timeout: 14000 },
  )
  assert(requests.length > count)
  assert.deepEqual(errors, [])
  console.log('五档时长、到期停止、保留本地活动、再来一轮通过')
} finally {
  await browser.close()
  if (server) await server.close()
}
