import assert from 'node:assert/strict'
import { gardenLife } from '../src/garden/life.js'
import { taskProgress } from '../src/garden/progress.js'
import { gestures, perform } from '../src/garden/gestures.js'
import { nextSteps, performances, wishesFor } from '../shared/garden-life.js'
import { decode, payload, lanes } from '../cloud/model.js'
const life = gardenLife()
const frame = { pose: {}, mode: 'idle', clock: 0 }
const advance = (dt, pose = {}, mode = 'idle') =>
  life.tick(dt, { ...frame, pose, clock: (frame.clock += dt), mode, sleeping: !!pose.sleep }, 50)
const ctx = () => ({
  life: life.packet(['feed', 'carrot', 'water'], true, true),
  needs: [76, 46, 57],
  mode: 'idle',
  soil: true,
  canCache: false,
  stored: 0,
  events: ['wave'],
  plan: 'watch',
  phase: 'observe',
})
life.choose('hungry')
assert.equal(taskProgress(life).result, '已吃 0 颗，还差 3 颗')
life.meal('feed', 2)
life.meal('feed', 2)
assert.equal(taskProgress(life).result, '已吃 1 颗，还差 2 颗')
const full = gardenLife()
full.restore(life.save())
full.tick(0.1, frame, 90)
assert.equal(taskProgress(full).result, '已吃 1 颗，已经饱啦')
assert.equal(taskProgress(full).count, 1)
assert.equal(life.tally, '1/3')
life.choose('hungry')
assert.equal(life.tally, '1/3')
life.meal('feed', 5)
life.meal('feed', 8)
assert(life.complete)
assert.equal(taskProgress(life).result, '已吃 3 颗，完成啦！')
assert(wishesFor(ctx()).includes('balance'))
life.choose('balance')
life.meal('feed', 3)
assert.equal(life.tally, '0/3')
life.meal('water', 0)
life.meal('cabbage', 1)
assert.equal(taskProgress(life).result, '还要跑轮')
assert.deepEqual(nextSteps(ctx()), ['jog', 'jogSoft'])
advance(2.6, { wheel: 1 })
assert(life.complete)
life.choose('vitality')
assert(nextSteps({ ...ctx(), needs: [17, 40, 60] }).every((x) => x.startsWith('nap')))
advance(2, { sleep: 1 })
assert.equal(taskProgress(life).result, '还要跑轮')
advance(3, { wheel: 1 })
assert(life.complete)
life.choose('delight')
const poses = new Set()
for (const key of Object.keys(performances)) {
  const c = ctx()
  const options = payload(lanes.fast, { images: [], companion: c }).questions.move.criteria
  assert(options[key])
  assert.equal(decode(lanes.fast, { answers: { move: { choice: key } } }, c).action, key)
  const pose = {}
  const yaw = perform(key, 0.65, pose)
  poses.add(JSON.stringify([pose, yaw]))
  life.perform(key, frame.clock)
  advance(1)
  assert(!life.complete)
  advance(1)
  assert(!nextSteps(ctx()).includes(key))
}
assert.equal(poses.size, 10)
assert.equal(life.tally, '10/10')
assert.equal(taskProgress(life).result, '已做 10 种，完成啦！')
assert(!wishesFor({ ...ctx(), needs: [75, 50, 10] }).includes('delight'))
assert(!nextSteps({ ...ctx(), life: { ...ctx().life, wish: 'solitude' } }).includes('wait'))
const restored = gardenLife()
restored.restore(life.save())
assert.deepEqual(restored.save(), life.save())
let apply
const motion = gestures({ setGestures: (fn) => (apply = fn), stopForSpace() {} }, life)
motion.observe({ target: (id) => (id === 'hand' ? { distance: 4, angle: 0 } : null) }, 0, false)
life.disturb(4)
motion.protest()
const show = (t, p = {}) => apply(p, 'idle', false, t, 0)
assert.equal(show(1).id, 'back')
assert.equal(show(4.41).angle, Math.PI)
assert.equal(show(4.43).id, 'quiet')
life.disturb(3)
motion.protest()
assert.equal(show(5).id, 'frown')
const paw = {}
assert.equal(show(5.53, paw).id, 'scratch')
assert(paw.scratch > 0.8 && paw.angry)
let open = false,
  bites = 0,
  swipes = 0,
  side = 0
for (let i = 0; i < 600; i++) {
  const p = {}
  assert.equal(show(5.55 + i * 0.01, p).id, 'scratch')
  assert(!p.bite && !p.foodSize)
  if (p.snap > 0.6 && !open) bites++
  open = p.snap > 0.6
  const next = Math.sign(Math.cos(p.swipe))
  if (next !== side) swipes++
  side = next
}
assert(bites >= 12 && swipes >= 29)
console.log('连续 6 秒咬合', bites, '次，左右挥爪交替', swipes, '次')
const run = {}
assert.equal(show(12.38, run).id, 'dash')
assert(run.stride > 30 && run.walk > 0.9)
assert.equal(apply({}, 'hold', true, 12.6, 0).id, 'back')
advance(7, { angry: 1 })
life.disturb(2)
const quiet = {}
assert.equal(show(14.45, quiet).angry, true)
advance(4, quiet)
assert.equal(life.upset, 0)
life.choose('solitude')
assert.equal(life.wish, 'delight')
console.log('三颗不同瓜子、均衡、休息、十种姿态不重复、同房恢复、转身三秒、挥爪快走与冷静通过')
