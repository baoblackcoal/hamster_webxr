import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { navigation } from '../src/vision/navigation.js'
import { explore } from '../src/vision/explore.js'

// 无渲染压力测试。近似眼睛朝向和遮挡，实际像素识别在 Chrome 用例中验证。
const corners = [
  [-4.2, 2.16],
  [4.2, 2.16],
  [4.2, -2.16],
  [-4.2, -2.16],
].map(([x, z]) => new Vector3(x, 0, z))
const obstacles = [
  [-2.28, 0.18, 0.68],
  [0, -0.4, 0.59],
  [2.13, 0.22, 0.61],
]
const { sample, route } = navigation(corners, obstacles)
let seed = 1337
Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pet = { pivot: { position: new Vector3() }, root: { rotation: { y: 0 } }, pose() {} }
const pos = pet.pivot.position
let item,
  used,
  visible,
  completed = 0,
  fail = 0,
  slowest = 0
const home = {
  corners,
  route,
  constrain(p) {
    assert(Math.abs(p.x) < 4.64 && Math.abs(p.z) < 2.54)
    for (const [x, z, r] of obstacles) assert(Math.hypot(p.x - x, p.z - z) >= r + 0.97, '碰到路障')
    return false
  },
  spawn(p, reset) {
    if (reset) {
      used = []
      visible = false
    }
    assert(!visible && used.length < 3)
    item = sample(p, used)
    assert(used.every((q) => q.distanceTo(item) > 2.35))
    visible = true
    used.push(item)
  },
  reach(nose) {
    if (!visible || nose.distanceTo(item) > 0.43) return null
    return (grip) => {
      if (grip === 1) visible = false
    }
  },
}
const brain = explore(pet, home)
for (let trial = 0; trial < 500; trial++) {
  brain.reset()
  const dt = trial % 2 ? 0.09 : 0.045
  let state, food
  for (let i = 0; i < 130 / dt; i++) {
    if (i % 3 === 0) {
      const dx = item.x - pos.x,
        dz = item.z - pos.z,
        d = Math.hypot(dx, dz)
      const delta = Math.atan2(dx, dz) - brain.bearing()
      const hidden = obstacles.some(([x, z, r]) => {
        const t = Math.min(1, Math.max(0, ((x - pos.x) * dx + (z - pos.z) * dz) / (d * d || 1)))
        return Math.hypot(pos.x + t * dx - x, pos.z + t * dz - z) < r
      })
      food =
        visible && !hidden && d > 1.1 && d < 4.35 && Math.cos(delta) > 0.26
          ? item
              .clone()
              .add(new Vector3((Math.random() - 0.5) * 0.14, 0, (Math.random() - 0.5) * 0.14))
          : null
    }
    state = brain.update(dt, { front: Infinity, food })
    if (i % 30 === 0) brain.choose(['hurry', 'walk', 'approach'][trial % 3], brain.bearing())
    if (state.done) {
      assert.equal(state.eaten, 3)
      assert.equal(used.length, 3)
      assert.equal(state.progress, 100)
      assert(pos.distanceTo(corners[0]) < 0.15)
      completed++
      slowest = Math.max(slowest, i * dt)
      break
    }
  }
  if (!state.done && fail++ < 3) console.log(trial, state, pos, item)
}
console.log({ completed, fail, slowest })
assert.equal(completed, 500)
