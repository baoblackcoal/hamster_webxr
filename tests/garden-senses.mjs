import assert from 'node:assert/strict'
import { gardenServer } from './garden-server.mjs'
import { launchChrome } from './chrome.mjs'
import { valid, payload, lanes, decode } from '../cloud/model.js'

const browser = await launchChrome()
const server = await gardenServer()
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 620 } })
  const calls = { fast: [], slow: [] },
    errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  await page.addInitScript(() => {
    const send = window.fetch
    window.timestamps = { fast: [], slow: [] }
    window.fetch = (url, init) => {
      if (String(url).endsWith('/api/vision'))
        timestamps[JSON.parse(init.body).kind].push(performance.now())
      return send(url, init)
    }
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
      if (e.detail.isScene) window.stageScene = e.detail
    })
  })
  await page.route('**/api/vision', async (r) => {
    const req = r.request(),
      { kind, companion: c, space } = req.postDataJSON()
    const t = await page.evaluate((k) => timestamps[k].at(-1), kind)
    const input = req.postDataJSON()
    assert(valid(input))
    assert.notDeepEqual(space, [10, 10, 10])
    const body = payload(lanes[kind], input)
    const prompt = body.state || body.messages[0].content[0].text
    assert(prompt.includes('厘米') && prompt.includes('当前注意'))
    console.log(
      kind,
      Math.round(t - (calls[kind].at(-1)?.t || t)),
      c.focus,
      c.food,
      c.plan,
      c.phase,
      c.target,
      c.signal,
      c.aim,
    )
    calls[kind].push({ t, c })
    assert.equal(c.mode, 'idle')
    assert(c.life.choosing)
    const options = kind === 'fast' ? Object.keys(body.questions.move.criteria) : []
    if (kind === 'fast') {
      assert.equal(c.life.wish, calls.slow.length === 1 ? 'hungry' : 'vitality')
      assert(options.length >= 2)
      if (
        !c.life.choosing &&
        !['finish', 'blocked'].includes(c.phase) &&
        c.signal === 'none' &&
        c.phase !== 'engage'
      ) {
        assert.equal(c.aim, c.target)
        assert(!options.includes('lean'))
      }
    }
    const key = kind === 'fast' ? options[0] : c.life.complete ? 'vitality' : 'hungry'
    const response = decode(
      lanes[kind],
      kind === 'fast'
        ? { answers: { move: { choice: key } } }
        : { choices: [{ message: { content: key } }] },
      c,
    )
    assert(response)
    await r.fulfill({
      json: response,
      headers: { 'Access-Control-Allow-Origin': 'http://localhost:5173' },
    })
  })
  const state = (s, timeout = 34000) => page.waitForSelector('body' + s, { timeout })
  await page.goto('http://localhost:5173/vision_mr')
  await state('[data-action=forage]')
  const item = await page.evaluate(() => {
    const w = stageScene.getObjectByName('platform').parent
    const items = w.children.filter((o) => o.name.startsWith('seed-'))
    const seed = items.sort((a, b) => a.position.length() - b.position.length())[0]
    window.first = seed
    seed.position.set(0.8, 0.09, 3.1)
    return seed.name
  })
  await state('[data-goal-phase=blocked]')
  assert(calls.fast[0].c.life.choosing)
  assert(calls.fast[0].c.life.foods.includes('feed'))
  assert(calls.fast[0].t > calls.slow[0].t)
  await state('[data-action=idle]')
  assert.equal(await page.getAttribute('body', 'data-stored'), '0')
  assert(await page.evaluate(() => first.visible))
  console.log('移动目标后取消取食', item)
  await page.evaluate(() => {
    const carrot = stageScene.getObjectByName('pickup-carrot')
    carrot.position.set(-0.95, 0, 0.56)
  })
  await state('[data-focus=carrot]')
  await state('[data-food=feed]', 42000)
  assert.equal(await page.getAttribute('body', 'data-goal-target'), 'feed')
  assert.equal(await page.getAttribute('body', 'data-progress'), '0/3')
  async function checkProgress(n) {
    assert.equal(await page.textContent('#task-goal'), '找到并吃掉 3 颗瓜子')
    assert.equal(
      await page.textContent('#task-result'),
      '已吃 ' + n + ' 颗，' + (n === 3 ? '完成啦！' : '还差 ' + (3 - n) + ' 颗'),
    )
    assert.equal(await page.locator('#task-meter .filled').count(), n)
    assert.equal(await page.locator('#task-meter i').count(), 3)
    await page.locator('#ai-card').screenshot({ path: 'test-output/meal-' + n + '.png' })
  }
  await checkProgress(0)
  await state('[data-progress="1/3"]')
  await checkProgress(1)
  console.log('附近新增胡萝卜，仍优先吃目标瓜子')
  await state('[data-action=idle]')
  await page.mouse.move(449, 275)
  await state('[data-focus=hand]')
  await state('[data-encounter^=hand]')
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(440 + 3 * i, 307)
    await page.waitForTimeout(235)
  }
  await state('[data-progress="2/3"]', 66000)
  await checkProgress(2)
  await state('[data-progress="3/3"]', 66000)
  await checkProgress(3)
  assert.equal(await page.textContent('#wish'), '填饱肚子')
  assert.match(await page.getAttribute('#wish', 'title'), /3\/3/)
  await page.click('#pet')
  await page.waitForFunction(() => document.querySelector('#wish').textContent === '填饱肚子')
  assert.deepEqual(await page.locator('#brain > *').allTextContents(), [
    '小仓鼠AI：',
    '动作：观察中',
    '目标：填饱肚子',
  ])
  await page.locator('#brain').screenshot({ path: 'test-output/garden-ai.png' })
  assert.equal(await page.getAttribute('body', 'data-stored'), '0')
  assert(calls.fast.some(({ c }) => c.life.done.includes('seed')))
  assert.equal(calls.slow.length, 1, '未完成前不重新选任务')
  await state('[data-wish=vitality]', 68000)
  assert.equal(calls.slow[1].c.life.done.length, 3)
  for (const key of ['fast', 'slow']) {
    const list = calls[key]
    assert(list.length >= 2)
    const gaps = list.slice(1).map(({ t }, i) => Math.round(t - list[i].t))
    console.log(key, '实测间隔 ms', gaps)
    assert(gaps.every((g) => g >= (key === 'fast' ? 5000 : 30000) - 50))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
}
