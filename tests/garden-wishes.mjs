import { gardenServer } from './garden-server.mjs'
import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'
import { decode, payload, lanes, valid } from '../cloud/model.js'
import { performances } from '../shared/garden-life.js'
import { allowedGoals } from '../shared/garden-policy.js'

const server = await gardenServer()
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 980, height: 700 } })
const errors = []
page.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e.message)
})
let goal = 'hungry'
const shot = (id) =>
  page.screenshot({ path: 'test-output/personality-' + id + '.jpg', quality: 92 })
const wait = (selector, timeout = 80000) => page.waitForSelector('body' + selector, { timeout })
try {
  await page.addInitScript(() => {
    // 模拟时钟只用于回归动画。实际云端的调用间隔在 garden-live 中测量。
    const raf = window.requestAnimationFrame.bind(window)
    const real = performance.now.bind(performance)
    const scale = 3
    performance.now = () => real() * scale
    window.requestAnimationFrame = (fn) => raf((t) => fn(t * scale))
    window.stages = []
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        const s = document.body.dataset.phase
        if (s && stages.at(-1) !== s) stages.push(s)
      }).observe(document.body, { attributes: true, attributeFilter: ['data-phase'] }),
    )
  })
  await page.route('**/api/vision', async (route) => {
    const input = route.request().postDataJSON()
    const { kind, companion: c } = input
    assert(valid(input), JSON.stringify(c))
    const body = payload(lanes[kind], input)
    const choices = kind === 'fast' ? Object.keys(body.questions.move.criteria) : allowedGoals(c)
    const id = kind === 'slow' && choices.includes(goal) ? goal : choices[0]
    if (kind === 'slow' || c.life.choosing)
      console.log(kind, id, c.life.wish, c.life.done.join(','), c.life.foods)
    const reply = decode(
      lanes[kind],
      kind === 'fast'
        ? { answers: { move: { choice: id } } }
        : { choices: [{ message: { content: id } }] },
      c,
    )
    assert(reply)
    await route.fulfill({
      json: reply,
      headers: { 'Access-Control-Allow-Origin': 'http://localhost:5173' },
    })
  })
  const open = async (id) => {
    goal = id
    await page.goto('http://localhost:5173/vision_mr')
    await wait('[data-wish="' + id + '"]')
    assert(await page.isVisible('#drawer'))
  }
  await open('hungry')
  await wait('[data-progress="3/3"]')
  goal = 'balance'
  await shot('hungry')
  await wait('[data-wish=balance]')
  await page.evaluate(() => document.querySelector('#feed').click())
  await page.waitForFunction(
    () => document.querySelector('#caption').textContent.includes('先不吃瓜子'),
    null,
    { timeout: 3000 },
  )
  await wait('[data-wish=balance][data-progress="3/3"]')
  await shot('balance')
  await open('vitality')
  await wait('[data-progress="2/2"]')
  await shot('rest')
  await open('delight')
  await wait('[data-phase=wavePaw]')
  await page.waitForTimeout(240)
  await shot('wave')
  await wait('[data-progress="10/10"]', 110000)
  console.log('十种表达', await page.evaluate(() => stages))
  const seen = await page.evaluate(() => stages)
  for (const key of Object.keys(performances)) assert(seen.includes(key), key)
  await shot('delight')
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) document.querySelector('#wave').click()
  })
  await wait('[data-phase=back][data-mood=生气]', 6000)
  await page.waitForTimeout(270)
  await shot('back')
  await page.mouse.move(490, 340)
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) document.querySelector('#wave').click()
  })
  await wait('[data-upset="2"][data-mood=生气][data-phase=frown],body[data-phase=scratch]', 6000)
  await page.waitForTimeout(160)
  await shot('angry')
  await wait('[data-phase=dash]', 22000)
  await shot('dash')
  await wait('[data-upset="0"]')
  assert.deepEqual(errors, [])
  console.log('完整生活场景通过')
} catch (error) {
  console.log(await page.evaluate(() => ({ ...document.body.dataset, history: stages.slice(-15) })))
  await shot('error')
  throw error
} finally {
  await browser.close()
  await server?.close()
}
