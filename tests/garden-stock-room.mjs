import assert from 'node:assert/strict'
import { launchChrome } from './chrome.mjs'

const site = process.env.SITE
assert(site?.startsWith('https://'), '请设置支持同房的 HTTPS 站点 SITE')
const browser = await launchChrome()
const errors = []
const pages = []
async function open(url, empty = false) {
  const p = await browser.newPage({ viewport: { width: 1024, height: 720 } })
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  if (empty)
    await p.addInitScript(() =>
      localStorage.setItem(
        'lizi.pantry.v1',
        JSON.stringify({ spent: Array(23).fill(true), seeds: [] }),
      ),
    )
  // 此处只验证同房协议，固定模型回复以免新目标引入随机拒食。
  await p.route('**/api/vision', (r) =>
    r.fulfill({
      json: r.request().postDataJSON().kind === 'fast' ? { action: 'wait' } : { goal: 'hungry' },
    }),
  )
  await p.goto(url, { timeout: 60000 })
  return p
}
const wait = (p, selector) => p.waitForSelector('body' + selector, { timeout: 35000 })
try {
  const host = await open(new URL('/vision_mr', site).href, true)
  await wait(host, '[data-online=yes][data-host=true][data-seeds="0"]')
  await host.click('#timer-toggle')
  const guest = await open(host.url())
  await wait(guest, '[data-host=false][data-people="2"][data-seeds="0"]')
  await guest.click('#tray')
  await guest.click('[data-refill=feed]')
  await Promise.all(pages.map((p) => wait(p, '[data-seeds="5"]')))
  await guest.click('[data-refill=water]')
  await guest.waitForSelector('[data-kind=water]:enabled')
  await guest.click('[data-kind=feed]')
  await Promise.all(pages.map((p) => wait(p, '[data-stored="1"][data-seeds="4"]')))
  await host.close()
  await wait(guest, '[data-host=true][data-seeds="4"]')
  const stock = await guest.evaluate(() => JSON.parse(localStorage.getItem('lizi.pantry.v1')))
  assert.equal(stock.spent.filter((v) => !v).length, 5)
  assert.equal(stock.spent[16], false)
  assert.equal(stock.seeds.length, 1)
  assert.deepEqual(errors, [])
  console.log('同房补给、喂食、扣除一颗和接管后的库存通过')
} catch (e) {
  for (const p of pages)
    if (!p.isClosed()) console.log(await p.evaluate(() => ({ ...document.body.dataset })))
  throw e
} finally {
  await browser.close()
}
