import { Group, Vector3 } from 'three'
import { onPlatform, front } from '../src/platform.js'
import { nest } from '../src/nest.js'
import assert from 'node:assert/strict'
import { journey } from '../src/journey.js'

const expected = ['approach', 'down', 'floor', 'onto', 'palm', 'off', 'back', 'up', 'home', 'done']
let count = 0
for (const fps of [10, 24, 60, 90]) {
  for (const hand of [
    null,
    new Vector3(-1.7, 1, 4),
    new Vector3(0.45, 2.5, 8),
    new Vector3(0.7, 0.22, 3.4),
    new Vector3(0, 1.5, 2.05),
  ]) {
    const path = journey(),
      history = []
    const last = new Vector3()
    let cancel = false,
      ground = 0,
      back = 0
    for (let i = 0; i < 20 * fps; i++) {
      const { phase, pos, age, done } = path.update(1 / fps, !!hand, hand, cancel, false)
      if (phase !== history.at(-1)) {
        if (phase === 'down')
          assert(onPlatform(pos.x, pos.z) && pos.z > front - 0.7, '应该在新垫边起跳')
        if (phase === 'floor' || phase === 'up')
          assert(!onPlatform(pos.x, pos.z), '落地步行及跳回的起点应在垫外')
        history.push(phase)
      }
      if (phase === 'palm' && age > 1) cancel = true
      if (phase === 'floor' || (phase === 'onto' && age === 0)) ground += pos.distanceTo(last)
      if (phase === 'back' || (phase === 'up' && age === 0)) back += pos.distanceTo(last)
      assert(pos.y >= -0.036)
      assert(pos.distanceTo(last) * fps < 40, '位置突变 ' + phase)
      last.copy(pos)
      if (done) break
    }
    assert.deepEqual(history, expected)
    assert(ground > 0.78 && back > 0.78, '地面步行距离不足')
    assert(last.length() < 0.01)
    count++
  }
}
console.log(count, '组不同帧率和掌心位置往返通过')
for (const stop of ['approach', 'down', 'floor', 'onto', 'palm']) {
  const path = journey()
  let cancel = false,
    done = false
  for (let i = 0; i < 1200; i++) {
    const frame = path.update(1 / 60, false, null, cancel, false)
    if (frame.phase === stop && frame.age > 0.15) cancel = true
    if (frame.done) {
      done = true
      break
    }
  }
  assert(cancel && done, '无法从动作返回 ' + stop)
}
const path = journey()
for (let i = 0; i < 600; i++) {
  const frame = path.update(1 / 60, true, new Vector3(0, 6, 5), false, false)
  if (i > 300) assert.equal(frame.phase, 'floor')
}
console.log('中途取消和高处等待通过')

// 从垫上出发、在门口放下、直接放在窝内，分别在进门前后及睡熟后唤醒。
const home = new Group()
home.rotation.y = -0.46
home.position.set(3.69, 0, -1.56)
const local = (p) => home.worldToLocal(p.clone())
const den = nest(home)
const porch = home.localToWorld(new Vector3(0.25, 0.46, 1.65))
const cotton = home.localToWorld(new Vector3(0, 0.52, 0.45))
assert(den.inside(porch) && den.inside(cotton))
assert(!den.inside(new Vector3()))
for (const origin of [null, porch, cotton]) {
  for (const wakeAt of [0.2, 0.77, 1.55, 3.2]) {
    den.begin(origin)
    let last = origin?.clone() || new Vector3()
    const step = (age, back) => {
      const { position } = den.update(age, back, {})
      assert(position.distanceTo(last) < 0.12, '进窝或唤醒时发生位置跳变')
      const pt = local(position)
      if (Math.abs(pt.z - 1.05) < 0.08) assert(Math.abs(pt.x) < 0.3, '应从拱门进出')
      if (origin === cotton && back === null) assert(pt.z < 0.5, '已在窝里时不应折返门口')
      last.copy(position)
    }
    for (let i = 1; i <= Math.round(wakeAt * 60); i++) step(i / 60, null)
    if (wakeAt > 3) assert(local(last).distanceTo(new Vector3(0, 0.32, 0.08)) < 1e-6)
    den.wake()
    for (let i = 0; i <= 144; i++) step(wakeAt + i / 60, i / 60)
    assert(last.length() < 1e-6)
  }
}
console.log('12 组进窝、途中唤醒和出门路径通过')
