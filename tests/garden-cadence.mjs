import assert from 'node:assert/strict'
import {
  decisionLanes,
  nextDecision,
  startDecision,
  saveCadence,
  restoreCadence,
} from '../src/garden/cadence.js'
import { gardenLife } from '../src/garden/life.js'
import { nextSteps } from '../shared/garden-life.js'
import { onPlatform, platform, stroll, gardenLayout } from '../src/platform.js'
import { gardenPaths } from '../src/garden/paths.js'
import { launchChrome } from './chrome.mjs'
import { gardenServer } from './garden-server.mjs'
import { valid } from '../cloud/model.js'

const lanes = decisionLanes()
const life = gardenLife()
assert.equal(nextDecision(lanes, 0, life, true), 'slow')
for (const [name, min, max] of [
  ['fast', 5000, 20000],
  ['slow', 30000, 60000],
]) {
  const lane = lanes[name]
  assert.equal(lane.min, min)
  assert.equal(lane.maxGap, max)
  for (let i = 0; i < 100; i++) {
    startDecision(lane, 0)
    assert(lane.next >= min && lane.next <= max)
  }
}
life.choose('discover')
const copy = decisionLanes()
lanes.slow.accepted = 1200
restoreCadence(copy, saveCadence(lanes, 10000), 500)
assert.equal(copy.slow.accepted + copy.slow.min, 21700)
assert.equal(Math.round(copy.slow.next - 500), Math.round(lanes.slow.next - 10000))
for (const id of ['roam', 'sniff']) life.earn(id)
assert.deepEqual(nextSteps({ life: life.packet([], true, true) }), ['butterfly', 'butterflySoft'])
assert.equal(nextDecision(lanes, 90000, life, false), undefined)
assert.equal(nextDecision(lanes, 90000, life, true), 'fast')
life.earn('watch')
assert(life.complete)
assert.equal(nextDecision(lanes, 90000, life, false), undefined)
assert.equal(nextDecision(lanes, 90000, life, true), 'slow')
assert(Math.abs((platform.radiusX * platform.radiusZ) / (6.29 ** 2 * 0.866) - 2) < 1e-6)
const prop = ([x, , z]) => ({ position: { x, z } })
const env = {
  home: prop(gardenLayout.home),
  ride: { base: prop(gardenLayout.wheel) },
  soil: { root: prop(gardenLayout.soil) },
  bowl: prop(gardenLayout.bowl),
}
const route = gardenPaths(env)
for (const [x, z] of [...gardenLayout.seeds, [-6.7, 2.1], [0.5, -6.9], [6.7, -4.2], [6.8, 1.65]]) {
  const path = route({ x, z }, 0.89)
  assert(path)
  for (let i = 0; i <= 100; i++) {
    const point = path.at(i / 100)
    assert(onPlatform(point.x, point.z, 0.7))
    for (const [obj, r] of [
      [env.home, 1.94],
      [env.ride.base, 1.88],
      [env.soil.root, 1.55],
      [env.bowl, 1.02],
    ])
      assert(Math.hypot(point.x - obj.position.x, point.z - obj.position.z) >= r - 1e-5)
  }
  const end = path.at(1)
  assert(Math.hypot(x - end.x, z - end.z) < 0.9)
}
for (let i = 0; i < 100; i++) {
  const path = stroll(env)
  for (const { x, z } of Object.values(path)) {
    assert(onPlatform(x, z, 1))
    assert((x / 6.29) ** 2 + ((z - platform.centerZ) / (6.29 * 0.866)) ** 2 > 1)
  }
}
console.log('随机间隔范围、任务完成条件、探索可达性和外圈散步通过')

const server = await gardenServer()
const browser = await launchChrome()
const p = await browser.newPage({ viewport: { width: 980, height: 700 } })
const calls = [],
  errors = []
p.on('pageerror', (e) => errors.push(e.message))
try {
  await p.addInitScript(() => {
    const now = performance.now.bind(performance)
    window.shift = 0
    performance.now = () => now() + shift
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', (e) => {
      if (e.detail.isScene) window.stageScene = e.detail
    })
  })
  await p.route('**/api/vision', async (r) => {
    const input = r.request().postDataJSON()
    const { kind, companion: c } = input
    if (!valid(input)) errors.push('无效模型请求')
    calls.push([kind, c.mode, c.life.wish, c.life.done.length])
    console.log(calls.at(-1))
    const json =
      kind === 'fast' ? { action: 'seekSeed' } : { goal: c.life.complete ? 'vitality' : 'hungry' }
    await r.fulfill({ json })
  })
  const wait = (sel) => p.waitForSelector('body' + sel, { timeout: 50000 })
  const jump = (ms) => p.evaluate((ms) => (window.shift += ms), ms)
  await p.goto('http://localhost:5173/vision_mr')
  await wait('[data-action=forage]')
  await p.selectOption('#model-duration', '9')
  // 将两个模型都推过最长间隔，动画时钟依然按真实帧推进。
  await jump(65000)
  await wait('[data-progress="1/3"]')
  assert.equal(calls.length, 2)
  await wait('[data-fast-o-k="2"]')
  await wait('[data-action=forage]')
  await p.evaluate(() => document.getElementById('pet').click())
  await jump(65000)
  await wait('[data-action=pet]')
  assert.equal(calls.length, 3)
  assert.equal(await p.textContent('#wish'), '填饱肚子')
  assert.equal(await p.getAttribute('body', 'data-progress'), '1/3')
  await wait('[data-action=forage]')
  await jump(65000)
  await wait('[data-progress="2/3"]')
  assert.equal(calls.length, 4)
  await wait('[data-fast-o-k="4"]')
  await wait('[data-food=feed]')
  const distance = await p.evaluate(() => {
    const mouth = stageScene.getObjectByName('mouth')
    const pos = mouth.getWorldPosition(mouth.position.clone())
    return Math.hypot(pos.x, pos.z)
  })
  assert(distance > 5, '第三颗应走到外圈取食')
  console.log('第三颗取食位置距中心', Math.round(distance * 6.2), '厘米')
  await p.screenshot({ path: 'test-output/garden-outer-meal.jpg', quality: 94 })
  await wait('[data-progress="3/3"]')
  assert.equal(calls.length, 5)
  await wait('[data-wish=vitality]')
  assert.deepEqual(calls.slice(0, 6), [
    ['slow', 'idle', '', 0],
    ['fast', 'idle', 'hungry', 0],
    ['fast', 'idle', 'hungry', 1],
    ['fast', 'idle', 'hungry', 1],
    ['fast', 'idle', 'hungry', 2],
    ['slow', 'idle', 'hungry', 3],
  ])
  assert.deepEqual(errors, [])
  console.log('跨分钟保留任务、等待动作回程、抚摸中断、原进度恢复、完成后换任务通过')
} finally {
  await browser.close()
  await server?.close()
}
