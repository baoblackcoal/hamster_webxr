import { launchChrome } from './chrome.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'

// 从网站的真实画面按固定动画步长采样，避免测试机渲染速度影响演示节奏。
const browser = await launchChrome()
const fps = 24
const video = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(fps),
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-crf',
    '17',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'design/lizi.mp4',
  ],
  { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
)
const done = once(video, 'exit')
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } })
  await page.addInitScript(() => {
    let callbacks = [],
      clock = 0
    window.requestAnimationFrame = (cb) => callbacks.push(cb)
    window.tick = (action, rate) => {
      if (action) document.getElementById(action).click()
      clock += 1000 / rate
      const batch = callbacks
      callbacks = []
      for (const f of batch) f(clock)
      return document.body.dataset.phase || document.body.dataset.action
    }
  })
  await page.goto(process.env.SITE || 'https://lizi-hamster.pages.dev/')
  await page.evaluate(() => document.fonts.ready)
  const events = { 16: 'hold', 108: 'pet', 238: 'hold', 340: 'feed' }
  let last = ''
  for (let i = 0; i < 480; i++) {
    const state = await page.evaluate(([id, rate]) => tick(id, rate), [events[i], fps])
    if (state !== last) console.log(i, state)
    last = state
    const shot = await page.screenshot({ type: 'jpeg', quality: 94, timeout: 8000 })
    if (!video.stdin.write(shot)) await once(video.stdin, 'drain')
  }
  assert.equal(last, 'idle')
} finally {
  video.stdin.end()
  await browser.close()
  assert.equal((await done)[0], 0)
}
