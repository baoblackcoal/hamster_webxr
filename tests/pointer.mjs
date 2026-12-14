import assert from 'node:assert/strict'
import { Ray, Scene, Vector3 } from 'three'
import { createPointer, inputRay } from '../src/xr-pointer.js'
import { Pinch } from '../src/xr-pinch.js'
import { PalmOffer } from '../src/xr-palm.js'

const joint = (x, y, z) => ({ transform: { position: { x, y, z } } })
const hand = new Map([
  ['index-finger-tip', joint(0.1, 0.2, -0.32)],
  ['index-finger-phalanx-distal', joint(0.1, 0.2, -0.3)],
])
const input = { targetRaySpace: {}, hand }
const frame = { getPose: () => null, getJointPose: (space) => space }
const ray = new Ray()
assert(inputRay(frame, input, {}, ray))
assert(ray.origin.equals(new Vector3(0.1, 0.2, -0.32)))
assert(ray.direction.equals(new Vector3(0, 0, -1)))
const beam = createPointer(new Scene())
beam.draw(ray, 0.5, true)
assert(beam.visible)
assert(beam.position.equals(ray.origin))
assert(new Vector3(0, 1, 0).applyQuaternion(beam.quaternion).distanceTo(ray.direction) < 1e-6)
hand.delete('index-finger-tip')
beam.draw(ray, 0.5, false, null)
assert(beam.position.equals(ray.origin))
assert.equal(inputRay(frame, input, {}, ray), false)
assert.equal(inputRay(frame, {}, {}, ray), false)
console.log('食指方向回退、射线对齐及追踪丢失检查通过')

const pinch = new Pinch()
assert(pinch.sample(0.019, 0, 10))
assert(!pinch.sample(0.026, 0, 120))
assert(!pinch.sample(Infinity, 0, 250))
assert(!pinch.sample(0.012, 0, 480))
assert(!pinch.native(500))
assert(!pinch.sample(0.04, 0, 520))
assert(!pinch.native(550))
assert(pinch.sample(0.018, 0, 820))
const trigger = new Pinch()
assert(trigger.sample(Infinity, 1, 10))
assert(!trigger.sample(Infinity, 0, 310))
assert(!trigger.native(330))
assert(trigger.sample(Infinity, 1, 590))
console.log('捏合防抖、临时丢失关节、扳机与原生事件去重通过')

const offer = new PalmOffer()
const open = { tracked: true, palmUp: 0.91, extended: 4, gap: 0.08 }
const center = new Vector3(0, 0, 0)
for (const change of [{ tracked: false }, { extended: 2 }, { gap: 0.02 }, { palmUp: -1 }]) {
  assert.equal(offer.sample({ ...open, ...change }, 0), false)
}
assert(offer.sample(open, 10))
assert.equal(offer.progress(center, 10, true), 0)
assert(offer.sample({ ...open, palmUp: 0.67 }, 250))
assert(offer.progress(center, 250, true) < 1)
center.x += 0.07
assert.equal(offer.progress(center, 530, true), 0)
assert.equal(offer.progress(center, 1050, true), 1)
offer.locked = true
assert.equal(offer.progress(center, 1800, true), 0)
assert.equal(offer.sample({ ...open, palmUp: 0.25 }, 1810), false)
offer.sample({ ...open, palmUp: 0.25 }, 2150)
assert.equal(offer.locked, false)
console.log('掌向、手指数量、移动重置计时和重复触发检查通过')
