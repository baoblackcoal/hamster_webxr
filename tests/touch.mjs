import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4193, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(process.env.SITE || 'http://localhost:4193/')
  await page.waitForSelector('body[data-action="idle"]')
  // 模拟头显浏览器支持 MR，但用户拒绝了会话权限。
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'xr', {
      value: {
        isSessionSupported: async () => true,
        requestSession: async () => {
          throw new DOMException('Denied', 'NotAllowedError')
        },
      },
    })
  })
  await page.tap('#mr')
  await page.waitForSelector('dialog[open]')
  assert.equal(await page.textContent('h2'), '未能启动 MR')
  await page.tap('#ok')
  await page.touchscreen.tap(195, 493)
  await page.waitForSelector('body[data-action="pet"]', { timeout: 3000 })
  await page.tap('#sleep')
  await page.waitForSelector('body[data-action="sleep"]', { timeout: 3000 })
  await page.waitForSelector('body[data-phase=nest]', { timeout: 10000 })
  await page.tap('#sleep')
  await page.waitForSelector('body[data-action="idle"]', { timeout: 8500 })
  await page.waitForTimeout(550)
  await page.screenshot({ path: 'test-output/touch.jpg', quality: 91 })
  await page.tap('#tray')
  await page.tap('#choices [data-kind=cabbage]')
  await page.waitForSelector('body[data-food="cabbage"]', { timeout: 7000 })
  await page.screenshot({ path: 'test-output/mobile-cabbage.jpg', quality: 91 })
  assert.equal(await page.getAttribute('#tray', 'aria-expanded'), 'false')
  console.log('触屏喂食篮选择白菜通过')
  assert.deepEqual(errors, [])
  console.log('模拟拒绝授权后，触摸抚摸、哄睡与唤醒通过')
} finally {
  await browser.close()
  if (server) await server.close()
}
