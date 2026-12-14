import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4195, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 740 },
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.log = []
    window.fxSamples = {}
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...other) {
      if (dest instanceof AudioDestinationNode && !window.fxMeter) {
        window.fxMeter = this.context.createAnalyser()
        connect.call(this, fxMeter)
        const buf = new Float32Array(fxMeter.fftSize)
        setInterval(() => {
          const { activity, action } = document.body.dataset
          if (activity !== 'auto') return
          fxMeter.getFloatTimeDomainData(buf)
          if (buf.some((v) => Math.abs(v) > 0.001)) fxSamples[action] = (fxSamples[action] || 0) + 1
        }, 40)
      }
      return connect.call(this, dest, ...other)
    }
    addEventListener('DOMContentLoaded', () => {
      let prev = ''
      new MutationObserver(() => {
        const { action, phase, pouch, palm, activity } = document.body.dataset
        const key = [action, phase, palm, pouch].join('/')
        if (prev !== key) log.push({ action, phase, pouch, palm, activity })
        prev = key
      }).observe(document.body, { attributes: true })
    })
  })
  await page.goto(process.env.SITE || 'http://localhost:4195/')
  const click = (id) => page.click('#' + id)
  const wait = (field, id, timeout = 12000) =>
    page.waitForSelector('body[data-' + field + '="' + id + '"]', { timeout })
  const shot = (name) => page.screenshot({ path: 'test-output/life-' + name + '.jpg', quality: 93 })
  await click('hold')
  await wait('phase', 'floor')
  await shot('walk')
  await wait('phase', 'palm')
  await page.waitForTimeout(1300)
  await shot('smell')
  await click('pet')
  await wait('palm', 'nuzzle')
  await page.waitForTimeout(520)
  await shot('nuzzle')
  assert.equal(await page.getAttribute('body', 'data-phase'), 'palm')
  for (const id of ['look', 'wash', 'stretch', 'rest', 'nap']) {
    await wait('palm', id, 24000)
    await page.waitForTimeout(900)
    await shot(id)
  }
  await click('hold')
  await wait('phase', 'back')
  await shot('back')
  await wait('action', 'idle')
  const phases = await page.evaluate(() =>
    log
      .map((s) => s.phase)
      .filter(Boolean)
      .filter((p, i, a) => p !== a[i - 1]),
  )
  console.log('往返', phases)
  assert.deepEqual(phases, [
    'approach',
    'down',
    'floor',
    'onto',
    'palm',
    'off',
    'back',
    'up',
    'home',
  ])
  await click('feed')
  await wait('pouch', 'full')
  await page.waitForTimeout(420)
  await shot('pouch')
  await wait('action', 'idle')
  for (const count of ['2', '3']) {
    await click('feed')
    await wait('stored', count)
    await wait('action', 'idle')
  }
  await click('feed')
  await page.waitForFunction(
    () => document.querySelector('#caption').textContent.includes('吃得干干净净'),
    null,
    { timeout: 12000 },
  )
  await wait('action', 'idle')
  console.log('掌心活动、藏粮和直接吃完通过')
  const expected = ['roam', 'wheel', 'forage', 'dig', 'sniff', 'cache', 'wash', 'sleep', 'stretch']
  const seen = []
  const end = Date.now() + 175000
  while (Date.now() < end && seen.length < expected.length) {
    const { activity, action } = await page.evaluate(() => ({
      ...document.body.dataset,
    }))
    if (activity === 'auto' && expected.includes(action) && !seen.includes(action)) {
      seen.push(action)
      console.log('自主活动', action)
      await page.waitForTimeout(action === 'sleep' || action === 'forage' ? 3480 : 1670)
      await shot('auto-' + action)
    }
    await page.waitForTimeout(310)
  }
  assert.deepEqual(seen.sort(), expected.sort())
  const levels = await page.evaluate(() => fxSamples)
  console.log('自主动作音效采样', levels)
  for (const action of ['dig', 'wheel', 'forage'])
    assert(levels[action] > 2, action + ' 没有对应声音')
  await click('pet')
  await wait('action', 'pet')
  assert.deepEqual(errors, [])
  console.log('自主活动循环、睡醒、交互接管通过')
} finally {
  await browser.close()
  if (server) await server.close()
}
