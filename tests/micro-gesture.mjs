import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from 'three'
import { BrowserDrive } from '../src/hand-drive.js'
import { PinchGesture } from '../src/xr-micro-gesture.js'

function sequence(yaw = 0) {
  const orientation = new Quaternion().setFromEuler(new Euler(0.25, yaw, 0.1))
  const origin = new Vector3(0.1, 1.25, -0.6)
  const gesture = new PinchGesture()
  const events = []
  let time = 0
  function frame({
    gap = 15,
    horizontal = 0,
    vertical = 0,
    depth = 0,
    target = 'forest',
    elapsed = 16,
  } = {}) {
    time += elapsed
    const pin = new Vector3(horizontal, vertical, depth)
      .multiplyScalar(0.001)
      .applyQuaternion(orientation)
      .add(origin)
    const sample = gap === null ? null : { pin, gap: gap / 1000 }
    const event = gesture.update(sample, time, orientation, target)
    if (event) events.push(event)
  }
  frame({ gap: 60 })
  return { frame, events }
}

for (const yaw of [0, 1.57, -2.7]) {
  for (const [direction, sign] of [
    ['right', 1],
    ['left', -1],
  ]) {
    const { frame, events } = sequence(yaw)
    frame({ horizontal: -50, gap: 40 })
    frame()
    for (let count = 0; count < 30; count++) frame()
    assert.deepEqual(events, [], '保持捏合不能自动打开链接')
    for (let count = 1; count <= 12; count++) {
      frame({ horizontal: count * 2 * sign, vertical: 3, depth: 2, gap: count % 2 ? 26 : 18 })
    }
    assert.deepEqual(events, [{ direction }])
    for (let count = 0; count < 20; count++) frame({ horizontal: -30 * sign })
    frame({ gap: 40 })
    assert.deepEqual(events, [{ direction }], '捏住往返不能重复滚动或打开链接')
  }
}

for (const motion of [
  { vertical: 40 },
  { depth: -30 },
  { horizontal: 25, vertical: 25 },
  { horizontal: 10 },
]) {
  const { frame, events } = sequence()
  frame()
  for (let count = 0; count < 16; count++) frame(motion)
  frame({ gap: 60 })
  assert.deepEqual(events, [], '滑动太短或方向偏离不应点击或滚动')
}

const jitter = sequence()
for (let count = 0; count < 40; count++) {
  jitter.frame({ horizontal: Math.sin(count) * 3, vertical: Math.cos(count) * 3 })
}
jitter.frame({ gap: 37 })
assert.deepEqual(jitter.events, [{ target: 'forest' }])
jitter.frame()
for (let count = 0; count < 20; count++) jitter.frame({ horizontal: 35 })
jitter.frame({ gap: 45 })
assert.equal(jitter.events.length, 1, '松手后的短时反弹不能重复触发')
jitter.frame({ elapsed: 150 })
for (let count = 0; count < 8; count++) jitter.frame({ horizontal: -20 })
assert.deepEqual(jitter.events[1], { direction: 'left' })

for (const interruption of [
  { gap: null },
  { elapsed: 260 },
  { horizontal: NaN },
  { target: 'lake' },
  { horizontal: 40 },
]) {
  const { frame, events } = sequence()
  frame()
  frame(interruption)
  for (let count = 0; count < 20; count++) frame()
  frame({ gap: 50 })
  assert.deepEqual(events, [], '追踪丢失、目标变更或单帧跳点不能触发操作')
}

const lost = sequence()
lost.frame()
lost.frame({ horizontal: 30 })
lost.frame({ gap: null })
for (let count = 0; count < 12; count++) lost.frame({ horizontal: 35 })
lost.frame({ gap: 50 })
assert.deepEqual(lost.events, [])
lost.frame()
for (let count = 0; count < 10; count++) lost.frame({ horizontal: 23 })
assert.deepEqual(lost.events, [{ direction: 'right' }])

const drive = new BrowserDrive()
assert.equal(drive.swipe('left', 0.5).response, '已到页首')
assert.equal(drive.swipe('right', 0.6).response, '向下滚动')
assert.equal(drive.current.progress, 0.6)
assert(drive.open('forest'))
drive.swipe('right', 1.3)
assert.equal(drive.current.progress, 1)
assert.equal(drive.swipe('right', 0.5).response, '已到页底')
assert.equal(drive.swipe('left', 0.5).response, '向上滚动')
assert.deepEqual(drive.current, { id: 'forest', progress: 0.5 })
assert(drive.open('back'))
assert.deepEqual(drive.current, { id: 'home', progress: 0.6 })
assert(drive.open('forward'))
assert.deepEqual(drive.current, { id: 'forest', progress: 0.5 })
assert(drive.open('back'))
assert(drive.open('stars'))
assert.equal(drive.canOpen('forward'), false)
assert.equal(drive.open('unknown'), false)
console.log('捏住横滑、面板旋转、抖动、防连发、丢帧重置、链接互斥、边界与历史通过')
