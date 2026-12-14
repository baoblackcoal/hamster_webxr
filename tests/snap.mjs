import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({ preview: { port: 4190 } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.once('pageerror', (e) => console.error(e))
  page.on('console', (m) => console.log(m.text().slice(0, 300)))
  await page.goto('http://localhost:4190/')
  const snap = async (name) => page.screenshot({ path: 'test-output/' + name + '.jpg', quality: 91 })
  await page.waitForTimeout(850)
  await snap('web')
  for (let i of process.argv.slice(2)) {
    if (i === 'mobile') await page.setViewportSize({ width: 390, height: 844 })
    else if (['wash', 'sniff', 'dig'].includes(i)) {
      await page.waitForSelector('body[data-action="' + i + '"]', { timeout: 35000 })
    } else await page.locator('#' + i).click({ timeout: 4000 })
    if (i !== 'mobile') await page.waitForSelector('body[data-action="' + i + '"]', { timeout: 6000 })
    await page.waitForTimeout(i === 'mobile' ? 350 : 2050)
    await snap(i)
  }
} finally {
  await browser.close()
  await server.close()
}
