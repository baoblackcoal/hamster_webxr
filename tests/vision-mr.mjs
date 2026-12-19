import { gardenMcp } from './garden-mcp.mjs'
import { preview } from 'vite'
import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'
const offline = process.argv.includes('--offline')
const server = offline ? await preview({ preview: { port: 4257, strictPort: true } }) : null
const site = offline ? 'http://localhost:4257/' : process.env.SITE || 'http://localhost:5173/'
const live = site.startsWith('https://')
const browser = await launchChrome()
const errors = []
async function tab() {
  const page = await browser.newPage({ viewport: { width: 1120, height: 760 } })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.stack?.slice(0, 440))
  })
  page.on('response', async (r) => {
    if (!r.ok() && r.status() >= 400) console.log('请求失败', new URL(r.url()).pathname, r.status())
    if (!r.url().endsWith('/api/vision')) return
    try {
      const { model, action, goal, message } = await r.json()
      console.log(r.status(), model, action || goal || message)
    } catch {
      console.log('response', r.status())
    }
  })
  if (process.argv.includes('--supplies'))
    await page.addInitScript(() => {
      localStorage.setItem(
        'lizi.pantry.v1',
        JSON.stringify({ spent: Array(23).fill(true), seeds: [] }),
      )
    })
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
      if (e.detail.isScene) window.scene = e.detail
    })
  })
  return page
}
const state = (p, selector, timeout = 22000) => p.waitForSelector('body' + selector, { timeout })
const shot = (p, id) => p.screenshot({ path: 'test-output/vision-mr-' + id + '.jpg', quality: 92 })
try {
  const web = await tab()
  await web.goto(site, { timeout: 55000 })
  await web.click('#garden-link')
  await web.waitForSelector('#hold')
  assert.equal(new URL(web.url()).pathname, '/vision_mr')
  if (offline || process.argv.includes('--mr-only')) {
    await gardenMcp(web, live)
    assert.deepEqual(errors, [])
  } else {
    await shot(web, 'start')
    if (live) await state(web, '[data-online=yes]')
    await web.waitForFunction(
      () => +document.body.dataset.fastOK && +document.body.dataset.slowOK,
      null,
      { timeout: 40000 },
    )
    const feeds = await web.evaluate(() =>
      Array.from(document.querySelectorAll('figure canvas'), (c) => c.toDataURL()),
    )
    assert.equal(feeds.length, 2)
    assert.notEqual(feeds[0], feeds[1])
    assert(await web.isVisible('#drawer'))
    assert(await web.isVisible('#binoculars'))
    assert.equal(await web.inputValue('#model-duration'), '3')
    await web.selectOption('#model-duration', '9')
    await web.click('#brain')
    await web.waitForSelector('#brain[aria-pressed=false]')
    await web.click('#brain')
    await web.waitForSelector('#brain[aria-pressed=true]')
    await web.click('#wave')
    await web.waitForFunction(() => document.querySelector('#caption').innerText.includes('叫我'))
    await web.click('#invite')
    const invite = await web.inputValue('#link')
    assert.equal(invite, web.url())
    await web.click('#share form button')
    for (const width of [320, 390, 740, 1120]) {
      await web.setViewportSize({ width, height: 760 })
      assert(
        await web.evaluate(
          () =>
            document.querySelector('h1').getBoundingClientRect().right <=
            document.querySelector('.tools').getBoundingClientRect().left,
        ),
        '工具栏重叠 ' + width,
      )
      if (width === 390) await shot(web, 'mobile')
    }
    console.log('双模型、双眼、招手、邀请链接和窄屏通过')
    const mr = live ? await tab() : web
    if (live) {
      await mr.goto(invite)
      await state(mr, '[data-people="2"][data-host=false]')
      await mr.waitForFunction(() => document.querySelector('#model-duration').value === '9')
      assert(await mr.isDisabled('#model-duration'))
      await mr.click('#perspective')
      await state(mr, '[data-view=first]')
      await mr.click('#feed')
      await Promise.all([web, mr].map((p) => state(p, '[data-action=feed]')))
      await Promise.all([web, mr].map((p) => state(p, '[data-stored="1"]')))
      console.log('同房喂食及鼓腮同步通过')
    }
    await gardenMcp(mr, live)
    if (live) await state(web, '[data-host=false][data-mr-peers="1"][data-action=hold]')
    if (live) {
      assert.equal(await mr.getAttribute('body', 'data-view'), 'third')
      assert.equal(await mr.inputValue('#model-duration'), '9')
      assert(await mr.isEnabled('#model-duration'))
      await mr.waitForFunction(
        () => +document.body.dataset.fastOK && +document.body.dataset.slowOK,
        null,
        { timeout: 22000 },
      )
      await web.click('#sleep')
      await state(mr, '[data-sleeping=yes]')
      await state(web, '[data-sleeping=yes]')
      await web.waitForTimeout(1800)
      await shot(web, 'shared')
      await mr.close()
      await state(web, '[data-host=true][data-people="1"]')
      assert.equal(await web.inputValue('#model-duration'), '9')
      assert(await web.isEnabled('#model-duration'))
      assert((await web.textContent('#time-left')) < '08:55')
      console.log('第一视角转入 MR、时长同步与剩余时间接管通过')
      await web.click('#pet')
      await state(web, '[data-action=pet]')
      console.log('网页哄睡、头显响应和离房后接管通过')
    }
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
  await server?.close()
}
