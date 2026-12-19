import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launchChrome } from './chrome.mjs'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await launchChrome()
try {
  const home = server.resolvedUrls.local[0]
  const page = await browser.newPage({ hasTouch: true })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(home)
  await page.waitForSelector('body[data-action="idle"]')
  const link = page.getByRole('link', { name: '手势浏览器', exact: true })
  assert.equal(await link.getAttribute('href'), '/hand/')
  assert.equal(await page.getAttribute('#vision', 'href'), '/vision')
  assert.equal(await page.getAttribute('#garden-link', 'href'), '/vision_mr')
  for (const [width, height] of [
    [1366, 768],
    [961, 720],
    [960, 720],
    [844, 390],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    const blocked = await page.evaluate(() => {
      const controls = document.querySelectorAll('header a, header button, #tray, #music')
      return Array.from(controls)
        .filter((control) => {
          const rect = control.getBoundingClientRect()
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
          return (
            rect.left < 0 ||
            rect.top < 0 ||
            rect.right > innerWidth ||
            rect.bottom > innerHeight ||
            !control.contains(hit)
          )
        })
        .map((control) => control.id)
    })
    assert.deepEqual(blocked, [], `${width}×${height} 下有控件被遮挡`)
  }
  await link.tap()
  await page.waitForURL(new URL('/hand/', home).href)
  await page.waitForSelector('#start-xr')
  const offset = () => page.locator('#page').evaluate((element) => element.scrollTop)
  assert.equal(await page.locator('#page a').count(), 4)
  await page.tap('[data-scroll="1"]')
  const saved = await offset()
  assert(saved > 0)
  await page.tap('[data-scroll="-1"]')
  assert.equal(await offset(), 0)
  await page.tap('a[href="#forest"].more')
  assert.equal(await page.textContent('h1'), '晨雾里的松林')
  await page.keyboard.press('ArrowDown')
  assert((await offset()) > 0)
  await page.tap('[data-target="back"]')
  assert.equal(await page.textContent('h1'), '山湖漫游记')
  await page.tap('[data-target="forward"]')
  assert((await offset()) > 0)
  await page.tap('[data-target="home"]')
  assert.equal(await offset(), 0)
  await page.goBack()
  await page.setViewportSize({ width: 1366, height: 768 })
  await link.press('Enter')
  await page.waitForURL(new URL('/hand/', home).href)
  await page.waitForSelector('#start-xr')
  await page.evaluate(() => Object.defineProperty(navigator, 'xr', { value: undefined }))
  await page.click('#start-xr')
  assert.match(await page.textContent('#status'), /无法使用 MR/)
  assert(await page.isEnabled('#start-xr'))
  await page.locator('#page').hover()
  await page.mouse.wheel(0, 350)
  await page.waitForFunction(() => document.querySelector('#page').scrollTop > 0)
  await page.click('a[href="#stars"]')
  assert.equal(await page.textContent('h1'), '山谷的第一颗星')
  await page.keyboard.press('ArrowLeft')
  assert((await offset()) > 0)
  await page.click('a[href="#lake"]')
  assert.equal(await page.textContent('h1'), '在湖岸等日落')
  await page.click('.more')
  assert.equal(await page.textContent('h1'), '山谷的第一颗星')
  await page.click('.more')
  assert.equal(await page.textContent('h1'), '山湖漫游记')
  assert.deepEqual(errors, [])
  console.log('首页六种尺寸、触屏、键盘、无 XR 时滚轮和文章间链接通过')
} finally {
  await browser.close()
  await server.close()
}
