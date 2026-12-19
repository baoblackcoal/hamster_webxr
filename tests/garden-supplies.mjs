import assert from 'node:assert/strict'
import { launchChrome } from './chrome.mjs'
import { gardenServer } from './garden-server.mjs'

const site = process.env.SITE || 'http://localhost:5173/'
const server = site.startsWith('http://localhost') ? await gardenServer() : null
const b = await launchChrome()
const p = await b.newPage({ viewport: { width: 1120, height: 760 } })
const errors = [],
  calls = []
p.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e.message)
})
const wait = (s) => p.waitForSelector('body' + s, { timeout: 50000 })
const shot = (id) => p.screenshot({ path: 'test-output/supplies-' + id + '.jpg', quality: 94 })
const location = () =>
  p.evaluate(() => {
    const world = scene.getObjectByName('platform').parent
    let pet = scene.getObjectByName('mouth')
    while (pet.parent !== world) pet = pet.parent
    return [pet.position.x, pet.position.z]
  })
const state = async () => p.evaluate(() => JSON.parse(localStorage.getItem('lizi.pantry.v1')))
// 待机嗅闻、转身有小幅位移，落脚点偏差限定在 5 毫米内。
async function checkStandingPoint([x, z]) {
  const [a, b] = await location()
  assert(Math.hypot(a - x, b - z) * 62 < 5, '栗子离开了原来的落脚点')
}
try {
  await p.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
      if (e.detail.isScene) window.scene = e.detail
    })
    // 预置只有外圈一颗瓜子和一杯水，其他食物已用完。
    if (!localStorage.getItem('lizi.pantry.v1'))
      localStorage.setItem(
        'lizi.pantry.v1',
        JSON.stringify({
          spent: Array.from({ length: 23 }, (_, i) => i !== 16 && i !== 20),
          seeds: [],
        }),
      )
  })
  await p.route('**/api/vision', (r) => {
    const { kind, companion: c } = r.request().postDataJSON()
    calls.push([kind, c.life.done.length])
    return r.fulfill({ json: kind === 'fast' ? { action: 'seekSeed' } : { goal: 'hungry' } })
  })
  await p.goto(new URL('/vision_mr', site).href, { timeout: 60000 })
  await wait('[data-progress="1/3"]')
  const meal = await location()
  assert(Math.hypot(...meal) > 4)
  await wait('[data-action=idle]')
  await p.waitForFunction(() => document.getElementById('reflex').textContent === '等你买瓜子')
  await p.waitForTimeout(5400)
  assert.deepEqual(calls, [
    ['slow', 0],
    ['fast', 0],
  ])
  await checkStandingPoint(meal)
  assert.equal((await state()).spent.filter(Boolean).length, 22)
  await p.click('#feed')
  await p.waitForSelector('#choices:not([hidden])')
  await shot('empty')
  await p.click('[data-refill=feed]')
  await wait('[data-seeds="5"]')
  await p.click('[data-refill=carrot]')
  await p.click('[data-refill=cabbage]')
  assert(await p.isDisabled('[data-refill=cabbage]'))
  await shot('ready')
  await wait('[data-progress="2/3"]')
  await wait('[data-action=idle]')
  const second = await location()
  console.log('外圈就餐及原地等待', meal, '下一站', second)
  assert(Math.hypot(...second) > 1)
  assert.deepEqual(calls.slice(0, 3), [
    ['slow', 0],
    ['fast', 0],
    ['fast', 1],
  ])
  await p.click('#timer-toggle')
  await p.evaluate(() => document.querySelector('[data-kind=water]').click())
  await wait('[data-food=water]')
  await wait('[data-action=idle]')
  await checkStandingPoint(second)
  assert.equal((await state()).spent[16], true)
  await p.reload()
  await wait('[data-seeds="4"]')
  await p.click('#timer-toggle')
  await p.click('#tray')
  assert(await p.isDisabled('[data-kind=water]'))
  assert(
    await p.evaluate(
      () =>
        scene.getObjectByName('pickup-water').visible &&
        !scene.getObjectByName('pickup-water').getObjectByName('liquid').visible,
    ),
  )
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(1000)
  await shot('mobile')
  await p.click('[data-refill=water]')
  assert(!(await p.isDisabled('[data-kind=water]')))
  assert.equal((await state()).spent[16], false)
  assert.equal(await p.getAttribute('body', 'data-food'), '')
  await p.evaluate(() => document.querySelector('[data-kind=carrot]').click())
  await wait('[data-action=feed]')
  await p.click('#pet')
  await wait('[data-action=pet]')
  assert.equal((await state()).spent[14], false)
  await wait('[data-action=idle]')
  await p.click('#wheel')
  await wait('[data-action=wheel]')
  await p.waitForFunction(() => {
    const world = scene.getObjectByName('platform').parent
    let pet = scene.getObjectByName('mouth')
    while (pet.parent !== world) pet = pet.parent
    return pet.position.z < -3.9
  })
  await p.click('#wheel')
  await wait('[data-action=idle]')
  const wheel = await location()
  assert(wheel[1] < -2 && Math.abs(wheel[0]) < 1)
  await p.click('#sleep')
  await wait('[data-sleeping=yes]')
  await p.click('#sleep')
  await wait('[data-action=idle]')
  const door = await location()
  assert(door[0] > 3 && door[1] < 0)
  console.log('跑轮旁停留', wheel, '睡醒走到门口', door)
  assert.deepEqual(errors, [])
  console.log('目标保留、耗尽等待、补给、刷新、空杯倒水及喂食中断通过')
} catch (e) {
  console.log(calls, await p.evaluate(() => ({ ...document.body.dataset })))
  await shot('failed')
  throw e
} finally {
  await b.close()
  await server?.close()
}
