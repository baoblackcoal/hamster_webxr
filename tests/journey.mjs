import { Vector3 } from 'three'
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
      if (phase !== history.at(-1)) history.push(phase)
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
