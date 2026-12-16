import { MathUtils } from 'three'
import { performances } from '../../shared/garden-life.js'

const smooth = MathUtils.smoothstep
const pi = Math.PI
// 相同的姿态参数也随房间状态传给另一端。挥爪和遮脸由肩膀到爪尖的骨架联动。
export function perform(id, t, p) {
  const w = smooth(t, 0, 0.3) * (1 - smooth(t, 1.32, 1.8))
  const wave = Math.sin(t * 10)
  let yaw = 0
  switch (id) {
    case 'wavePaw':
      p.salute = w
      p.sway = w * wave
      p.tilt = 0.18 * w
      break
    case 'peek':
      p.cover = w * (0.7 + 0.3 * Math.sin(t * 6))
      p.crouch = w * 0.5
      p.turn = 0.26 * wave * w
      break
    case 'bow':
      p.low = 0.8 * w
      p.gaze = 0.47 * w
      p.joy = 0.65 * w
      break
    case 'wink':
      p.wink = w
      p.tilt = -0.34 * w
      p.joy = 0.33 * w
      break
    case 'twirl':
      yaw = 2 * pi * smooth(t, 0.12, 1.64)
      p.walk = w
      p.stride = t * 19
      break
    case 'nod':
      p.gaze = w * 0.32 * Math.cos((6 * pi * t) / 1.65)
      p.crouch = 0.22 * w * (1 + wave)
      break
    case 'ears':
      p.ears = w * wave
      p.tilt = w * 0.22 * Math.cos(t * 5)
      p.sniff = 0.22 * w
      break
    case 'clap':
      p.clap = w * (0.5 + 0.5 * wave)
      p.stretch = w * 0.4
      p.joy = w * 0.35
      break
    case 'stand':
      p.lookout = w
      p.gaze = -0.33 * w
      p.turn = 0.21 * w * Math.cos(t * 4)
      break
    case 'cuddle':
      p.clap = w
      p.tilt = w * 0.37
      p.joy = 0.76 * w
      break
  }
  return yaw
}

export function gestures(game, life) {
  let trick = '',
    start = 0,
    owner = 0,
    hand = null,
    stage = 0,
    at = null,
    swat = false
  function begin(id, time) {
    trick = id
    start = time
    life.perform(id, time)
  }
  function protest() {
    trick = ''
    stage = life.upset
    at = null
    swat = false
    game.stopForSpace()
  }
  function apply(p, mode, settled, clock, angle) {
    if (!life.upset) stage = 0
    if ((mode !== 'idle' && !settled) || p.sleep > 0.3 || p.bite) return
    if (stage) {
      if (at === null) {
        at = clock
        swat = stage === 2 && hand != null
      }
      const t = clock - at
      const onPalm = mode === 'hold'
      const back = owner + pi
      const note = (id, text, yaw, x = 0, z = 0) => ({ id, text, angle: yaw, x, z, angry: true })
      Object.assign(p, { joy: 0, lookout: 0, angry: 1, turn: 0, tilt: 0, gaze: 0, wash: 0 })
      if (stage === 1 && t < 3.42) {
        p.walk = t < 0.42 ? 0.65 : 0
        p.turn = 0.09 * Math.sin(t * 4)
        return note('back', '让我自己待一会儿吧', back)
      }
      if (stage === 2 && t < 1.2) {
        p.scratch =
          swat && hand != null && t > 0.32 ? Math.sin(((t - 0.32) * pi * 2) / 0.88) ** 2 : 0
        p.low = 0.24
        return note(p.scratch ? 'scratch' : 'frown', '先别碰我啦！', hand ?? owner)
      }
      if (stage === 2 && t < 3.9 && !onPalm) {
        const u = (t - 1.2) / 2.7
        const d = 1.35 * Math.sin(pi * u) ** 2
        p.walk = Math.min(1, Math.abs(Math.sin(2 * pi * u)) * 1.8)
        p.stride = t * 32
        p.low = 0.64
        return note(
          'dash',
          '让我跑开透口气',
          u < 0.5 ? back : owner,
          Math.sin(back) * d,
          Math.cos(back) * d,
        )
      }
      if (stage === 2 && onPalm && t < 3.9) return note('back', '我想回垫子上', back)
      stage = 0
    }
    if (trick) {
      const age = clock - start
      if (age >= 1.8) {
        trick = ''
        return
      }
      const yaw = perform(trick, age, p)
      return { id: trick, text: performances[trick], angle: owner + yaw }
    }
    if (life.upset) {
      p.angry = 1
      p.joy = 0
      return { id: 'quiet', text: '给我一点时间，好吗？', angle: owner + 0.95 }
    }
  }
  game.setGestures(apply)
  return {
    begin,
    protest,
    cancel() {
      trick = ''
    },
    get busy() {
      return !!stage || !!trick
    },
    observe(reading, rotation, xr) {
      const person = reading.target('person')
      const finger = reading.target('hand')
      if (at === null || !stage) owner = xr && person ? rotation + person.angle : 0
      hand = finger && finger.distance < 13 ? rotation + finger.angle : null
      if (stage === 2 && at !== null && hand !== null) swat = true
    },
  }
}
