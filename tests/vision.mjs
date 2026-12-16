import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4233, strictPort: true } })
const browser = await launchChrome()
const site = process.env.SITE || 'http://localhost:4233/'
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (err) => {
    console.log(err.message)
    errors.push(err.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 110))
  })

  const local = site === 'http://localhost:5173/' || site.startsWith('https://')
  const live = local && process.env.AI_TEST === '1'
  const service = site.startsWith('https://')
    ? new URL('/api/vision', site).href
    : 'http://127.0.0.1:5188/api/vision'
  const calls = []
  let mode = 'normal'
  page.on('request', (req) => {
    if (req.url() !== service || req.method() !== 'POST') return
    const { kind, goal, task, images } = req.postDataJSON()
    assert.equal(images.length, 2)
    assert.notEqual(images[0], images[1])
    calls.push({ kind, goal, ...task })
  })
  if (local && !live)
    await page.route(service, async (route) => {
      const { kind, task } = route.request().postDataJSON()
      if (mode === 'offline' || mode === kind)
        return route.fulfill({ status: 502, json: { message: '模拟离线' } })
      if (kind === 'slow' && mode === 'normal')
        await new Promise((resolve) => setTimeout(resolve, 2200))
      return route.fulfill({
        json:
          kind === 'slow'
            ? { goal: task.eaten === 3 ? 'home' : 'seek', note: '找圆圈里的瓜子' }
            : { action: task.food ? 'approach' : 'hurry' },
      })
    })
  await page.goto(site, { timeout: 45000 })
  await page.click('#vision')
  await page.waitForSelector('body[data-action]', { timeout: 15000 })
  const info = () =>
    page.evaluate(() => ({
      ...document.body.dataset,
      text: document.querySelector('aside').innerText,
    }))
  const shot = (name) =>
    page.screenshot({
      path: 'test-output/vision-' + (live ? 'live-' : local ? 'mock-' : 'web-') + name + '.jpg',
      quality: 93,
    })
  assert.equal(new URL(page.url()).pathname, '/vision')
  const feeds = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('figure canvas'), (c) => c.toDataURL('image/jpeg')),
    )
  const first = await feeds()
  assert.notEqual(first[0], first[1])
  if (local) {
    await page.waitForSelector('body[data-model=dual][data-fast-calls="1"][data-slow-calls="1"]', {
      timeout: 4500,
    })
    assert.deepEqual(
      calls
        .slice(0, 2)
        .map((c) => c.kind)
        .sort(),
      ['fast', 'slow'],
    )
    if (!live)
      await page.waitForSelector(
        'body[data-slow=pending][data-fast=ready]:not([data-progress="0"])',
      )
  }
  console.log('刚进入', await info())
  assert.equal((await info()).spawned, '1')
  assert.equal((await info()).available, '1')
  await shot('start')
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('body[data-action=eat][data-eaten="' + i + '"]', { timeout: 80000 })
    const state = await info()
    assert.equal(state.seen, String(i + 1))
    assert.equal(state.done, 'false')
    console.log('进食', i + 1, state.progress, state.text)
    await page.waitForSelector('body[data-available="0"][data-eaten="' + i + '"]', {
      timeout: 6000,
    })
    assert.equal((await info()).spawned, String(i + 1))
    await page.waitForTimeout(400)
    await shot('eat-' + (i + 1))
    await page.waitForSelector('body[data-eaten="' + (i + 1) + '"]')
    const after = await info()
    assert.equal(after.spawned, String(Math.min(i + 2, 3)))
    assert.equal(after.available, i === 2 ? '0' : '1')
    assert.equal(await page.locator('i.eaten').count(), i + 1)
    if (i === 0 && !live) {
      await page.click('#pause')
      assert.equal(await page.textContent('#thought'), '已暂停')
      const paused = await feeds(),
        count = calls.length
      await page.waitForTimeout(1650)
      assert.deepEqual(await feeds(), paused)
      assert.equal(calls.length, count)
      await page.click('#pause')
      assert.notEqual(await page.textContent('#thought'), '已暂停')
      await page.click('#blocks')
      assert.equal(await page.getAttribute('#blocks', 'aria-pressed'), 'false')
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForTimeout(720)
      await shot('mobile')
    }
  }
  await page.waitForSelector('body[data-done=true][data-model=complete]', { timeout: 75000 })
  const end = await info()
  console.log('回到起点', end)
  assert.equal(end.leg, '4')
  assert.equal(end.progress, '100')
  assert.equal(end.contacts, '0')
  assert.equal(end.eaten, '3')
  assert.notEqual((await feeds())[0], first[0])
  if (local) {
    assert(+end.fastOK > 0 && +end.slowOK > 0)
    assert(+end.fastCalls <= 32 && +end.slowCalls <= 7)
    assert(calls.some((x) => x.eaten >= 1 || x.progress > 0))
    if (!live) assert(calls.some((x) => x.kind === 'fast' && x.goal === 'seek'))
  } else assert.equal(calls.length, 0)
  const total = calls.length
  await page.waitForTimeout(1800)
  assert.equal(calls.length, total)
  await shot('finish')
  if (!live) {
    mode = 'offline'
    await page.click('#brain')
    await page.waitForSelector('body[data-eaten="0"][data-done=false]')
    if (local) {
      await page.waitForSelector('body[data-model=local] #thought:has-text("模拟离线")')
      for (const k of ['fast', 'slow']) {
        mode = k
        await page.click('#reset')
        const other = k === 'fast' ? 'slow' : 'fast'
        await page.waitForSelector('body[data-' + k + '=error][data-' + other + '=ready]')
      }
      await page.click('#brain')
      assert.equal((await info()).model, 'local')
    } else {
      await page.click('#brain')
      assert.equal(await page.isVisible('#local'), true)
      await page.click('dialog form button')
    }
  }
  await page.click('.home')
  await page.waitForSelector('#vision')
  await page.waitForLoadState('load')
  for (const width of [390, 320, 375, 490, 740, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    assert(
      await page.evaluate(
        () =>
          document.querySelector('h1').getBoundingClientRect().right <=
          document.querySelector('.tools').getBoundingClientRect().left,
      ),
      '首页工具栏重叠 ' + width,
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
}
