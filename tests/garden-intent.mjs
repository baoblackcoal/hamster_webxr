import assert from 'node:assert/strict'
import { intentions } from '../src/garden/intent.js'
import { allowedActions, allowedGoals, phases } from '../shared/garden-policy.js'
import { decode, payload, lanes } from '../cloud/model.js'

const context = {
  mode: 'idle',
  mood: '好奇',
  needs: [88, 38, 13],
  events: ['arrive'],
  stored: 2,
  food: 'feed',
  soil: true,
  canCache: true,
  signal: 'none',
  aim: 'feed',
  target: 'feed',
  range: 11,
  bearing: 12,
  reaction: '',
  phase: 'prepare',
  plan: 'forage',
  focus: 'flower',
  nearby: [['flower', 5, 12, 0]],
}
let cases = 0
for (const plan of allowedGoals(context))
  for (const phase of Object.keys(phases).slice(1)) {
    const companion = { ...context, plan, phase }
    const list = allowedActions(companion)
    const body = payload(lanes.fast, { images: [], companion })
    assert.deepEqual(Object.keys(body.questions.move.criteria), list)
    assert(list.length >= 2)
    for (const id of list) {
      assert.equal(decode(lanes.fast, { answers: { move: { choice: id } } }, companion).action, id)
      assert(!allowedActions({ ...companion, reaction: id }).includes('lean'))
      assert(allowedActions({ ...companion, needs: [20, 60, 70], reaction: id }).length >= 2)
    }
    cases++
  }
assert.equal(decode(lanes.fast, { answers: { move: { choice: 'lean' } } }, context), null)
assert.equal(
  decode(
    lanes.slow,
    { choices: [{ message: { content: 'wheel' } }] },
    { ...context, mode: 'hold' },
  ),
  null,
)
assert(!allowedGoals({ ...context, soil: false }).includes('dig'))
assert(!allowedGoals({ ...context, canCache: false }).includes('cache'))
assert(!allowedGoals({ ...context, needs: [23, 90, 20] }).includes('wheel'))
console.log(cases, '组目标和阶段的云端、浏览器选项一致')

const actions = []
const game = {
  mode: 'idle',
  goalPhase: 'prepare',
  canCache: true,
  canDig: true,
  plan() {},
  interest() {},
  approach() {},
  abandon(id) {
    actions.push('cancel-' + id)
  },
  express(id, angle) {
    actions.push([id, angle])
  },
}
const task = intentions(game, { resolve: () => true })
const seed = { id: 'feed', item: {}, angle: 0.66, pitch: 0.1, distance: 11 }
const flower = { id: 'flower', angle: -1, distance: 4 }
const wheel = { id: 'wheel', angle: -0.8, distance: 17 }
const hand = { id: 'hand', angle: 0.3, distance: 4 }
const scene = {
  food: seed,
  focus: flower,
  signal: 'none',
  locate: (x) => x,
  target: (id) => (id === 'wheel' ? wheel : flower),
}
const frame = { mode: 'idle', pose: {}, mood: '好奇', energy: 80 }
const request = () => ({ ...context, ...task.step().fields })
task.update(0, frame, scene)
assert(task.assign('forage', scene, context))
const token = task.epoch,
  first = request()
assert.equal(first.aim, 'feed')
assert(task.apply('turn', token, first))
assert.deepEqual(actions.at(-1), ['turn', seed.angle])
game.goalPhase = 'approach'
task.update(1500, { ...frame, mode: 'forage' }, { ...scene, signal: 'sudden', interrupt: hand })
assert(!task.apply('turn', token, first))
assert.equal(request().target, 'feed')
assert.equal(request().aim, 'hand')
assert(task.apply('shy', token, request()))
task.update(1700, frame, { ...scene, signal: 'offer', interrupt: { ...seed, id: 'carrot' } })
assert.deepEqual(allowedActions(request()), ['turn', 'nose'])
task.update(3500, frame, scene)
assert.equal(request().aim, 'feed')
assert(task.apply('hurry', token, request()))
const pending = request()
task.update(4050, frame, { ...scene, locate: () => null })
assert.equal(request().phase, 'blocked')
assert(!task.apply('hurry', token, pending))
assert(actions.includes('cancel-forage'))
assert(!task.assign('forage', scene, context))
task.update(6000, frame, scene)
assert(task.assign('wheel', scene, context))
assert.equal(request().aim, 'wheel')
assert(!task.apply('turn', token, first))
task.clear()
assert(!task.apply('hurry', task.epoch, pending))
task.update(10000, frame, scene)
assert(task.assign('forage', scene, context))
game.goalPhase = 'engage'
task.update(
  12500,
  { ...frame, mode: 'forage', pose: { bite: 0.9 } },
  { ...scene, locate: () => null },
)
assert.equal(request().phase, 'engage')
assert(!task.apply('blink', task.epoch, request()))
game.goalPhase = 'finish'
task.update(16000, frame, scene)
assert(task.apply('wipe', task.epoch, request()))
console.log('锁定食物、避让和继续、递食、目标移走、迟到回复、咀嚼保护和餐后擦脸通过')
