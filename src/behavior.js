import { MathUtils } from 'three'
import { journey } from './journey'
import { routine, palmActivity } from './habits'
import { track } from './room'
import { active, play, $ } from './ui'
const smooth = MathUtils.smoothstep
const heart =
  '<svg viewBox="0 0 32 28"><path d="M16 27C13 24 1 17 1 9S12-2 16 5C21-2 31 1 31 9S19 25 16 27"/></svg>'
const intervals = {
  idle: 5.6,
  roam: 6.8,
  forage: 7.5,
  stretch: 3.1,
  cache: 6.4,
  wash: 3.4,
  dig: 3.2,
  sniff: 4.5,
  feed: 5.3,
  pet: 3.8,
  wheel: 10,
  hold: Infinity,
  sleep: Infinity,
}
export function behavior(pet, person, ride) {
  let attention = 0,
    lookX = 0,
    lookY = 0
  function interest(x, y) {
    lookX = MathUtils.clamp(x, -1, 1)
    lookY = MathUtils.clamp(y, -1, 1)
    attention = 1.85
  }
  let mode = 'idle',
    elapsed = 0,
    schedule = routine(),
    queue = '',
    ending = false,
    release = 0,
    auto = false
  let bubble = '',
    caption = '',
    cheek = 0,
    stored = 0,
    stash = false,
    meals = 0,
    storedAt = -60,
    startPouch = 0,
    route = null,
    contact = null,
    lost = false,
    settled = false,
    cuddle = -10,
    wait = 5.6,
    roamX = 0,
    roamZ = 0,
    clock = 0
  function enter(id, natural = false) {
    elapsed = 0
    mode = id
    settled = false
    queue = ''
    ending = false
    auto = natural
    if (id === 'idle') wait = natural ? 1.2 + Math.random() * 1.6 : 5.6
    if (id === 'roam') {
      roamX = -0.5 - Math.random() * 0.9
      roamZ = 1.2 + Math.random() * 0.68
    }
    if (id === 'hold') {
      route = journey()
      contact = null
      lost = false
    }
    if (id === 'feed' || id === 'forage') {
      stash = id === 'forage' || meals % 3 !== 1
      if (stash && !stored) cheek = meals % 2 === 0 ? 1 : -1
      startPouch = stored
      meals++
    }
    document.body.dataset.phase = ''
    document.body.dataset.activity = natural ? 'auto' : 'manual'
    active(id)
    document.body.dataset.action = id
  }
  function finish(next) {
    queue = next
    if (ending) return
    release = elapsed
    ending = true
  }
  function act(id) {
    if (settled && id === 'pet' && !ending) {
      cuddle = clock
      play('pet')
      return
    }
    if (mode === 'sleep' && id === 'pet') id = 'sleep'
    if (mode === id) id = 'idle'
    play(id)
    if (mode === 'idle') enter(id)
    else finish(id)
  }
  enter('idle')
  function update(dt, isXR, mobile) {
    clock += dt
    elapsed += dt
    attention = Math.max(0, attention - dt)
    const t = clock,
      u = elapsed,
      s = (a, b) => smooth(u, a, b)
    const max = mode === 'idle' ? wait : auto && mode === 'sleep' ? 9.5 : intervals[mode],
      fade =
        mode === 'wheel'
          ? 1.55
          : mode === 'hold'
            ? Infinity
            : ['forage', 'cache', 'roam'].includes(mode) || (auto && mode === 'sleep')
              ? 1.28
              : 0.85
    if (!ending && Number.isFinite(max) && u > max - fade && mode !== 'idle') finish('')
    if (mode === 'idle' && u > max) {
      if (!schedule.length) schedule = routine()
      let next = schedule.shift()
      if (next === 'cache' && !stored) next = 'sniff'
      enter(next, true)
      return update(0, isXR, mobile)
    }
    if (ending && u >= release + fade) {
      enter(queue || 'idle', auto && !queue)
      return update(0, isXR, mobile)
    }
    const a = elapsed,
      exit = ending ? 1 - smooth(a - release, 0, fade) : 1
    const phase = (x, y) => smooth(a, x, y) * exit
    const pose = {}
    let trip = null,
      handPose = '',
      stage = ''
    if (stored && t - storedAt > 47) stored = Math.max(0, stored - dt * 0.34)
    let x = 0,
      z = 0,
      angle = -0.12,
      reach = 0,
      icon = heart,
      msg = '',
      snack = false
    if (mode === 'idle') {
      const interest = smooth(attention, 0, 0.87) * smooth(a, 0, 0.5)
      pose.turn = 0.14 * Math.sin(t * 0.91) + lookX * 0.394 * interest
      pose.gaze = lookY * 0.174 * interest
      pose.tilt = 0.076 * Math.cos(t * 1.35)
      pose.sniff = 0.13 * interest + 0.21 * Math.max(0, Math.sin(t * 2.34)) ** 5
    }
    if (mode === 'sniff' || mode === 'dig') {
      const f = phase(0, 0.78)
      const dig = mode === 'dig'
      x = f * (dig ? -0.44 : 0.55) * Math.sin(a * 0.82)
      z = f * (dig ? 0.27 : 0.4)
      pose.dig = dig ? f : 0
      pose.low = f * 0.84
      pose.walk = f * (dig ? 0.89 : Math.abs(Math.cos(a * 0.82)))
      pose.sniff = f * (0.37 + (dig ? 0.233 : 0.11) * Math.sin(10 * t))
      angle += f * (dig ? -0.59 : 0.47 * Math.cos(a * 0.94))
      icon = dig ? '⋯' : '?'
    }
    if (mode === 'wash') {
      pose.wash = phase(0, 0.41)
      pose.tilt = 0.094 * Math.sin(t * 7)
      icon = '♫'
    }
    if (mode === 'roam') {
      const p = phase(0, 1.43),
        q = phase(2.32, 4.16)
      x = roamX * p + (0.51 - roamX) * q
      z = roamZ * p - 0.32 * q
      const moving = ending
        ? Math.sin(Math.PI * exit)
        : Math.max(Math.sin(Math.PI * s(0, 1.43)), Math.sin(Math.PI * s(2.32, 4.16)))
      pose.walk = Math.min(1, moving * 1.65)
      pose.low = 0.65 * pose.walk + 0.25 * exit
      pose.sniff = 0.36 * (1 - pose.walk) * exit
      angle += exit * (ending ? Math.atan2(-x, -z) : -0.58 + 2.24 * s(1.65, 2.6) - 1.7 * s(4.1, 5.2))
      icon = ''
    }
    if (mode === 'stretch') {
      pose.stretch = phase(0, 1.1)
      pose.yawn = phase(0.26, 1.2)
      pose.gaze = -0.28 * pose.stretch
      icon = ''
    }
    if (mode === 'cache' || mode === 'forage' || (auto && mode === 'sleep')) {
      const go = phase(0, 1.46)
      const bowl = mode === 'forage'
      x = (bowl ? 0.79 : 1.97) * go
      z = (bowl ? 0.85 : -0.98) * go
      const walk = ending ? Math.sin(Math.PI * (1 - exit)) : Math.sin(Math.PI * s(0, 1.46))
      pose.walk = Math.min(1, walk * 1.6)
      pose.low = 0.78 * pose.walk
      angle += go * (ending ? -1.7 : bowl ? 1.53 - 1.73 * s(2.14, 2.99) : 2.18 - 2.32 * s(2, 3.56))
      if (bowl) {
        const sniff = phase(1.02, 1.64) * (1 - s(1.91, 2.63))
        pose.low = Math.min(0.9, pose.low + 0.72 * sniff)
        pose.sniff = 0.37 * sniff
      } else if (mode === 'cache') {
        pose.dig = phase(1.36, 1.78) * (1 - s(3.98, 4.65))
        pose.low += 0.78 * pose.dig
        pose.bite = phase(2.5, 3.05) * (1 - s(3.65, 4.12))
        pose.foodSize = pose.bite
        if (!ending && a > 2.56) stored = Math.max(0, stored - dt * 1.28)
        msg = '在窝边刨个小坑，藏好瓜子'
      }
      icon = ''
    }
    if (mode === 'pet') {
      reach = phase(0.54, 1.55)
      const smell = phase(0, 0.36) * (1 - s(0.58, 1.395))
      pose.turn = -0.72 * smell
      pose.sniff = 0.619 * smell
      pose.low = 0.374 * smell
      pose.joy = phase(1.289, 1.59)
      pose.tilt = -0.09 + 0.085 * Math.sin(t * 5)
      msg = a < 1.22 ? '先闻闻你的手' : '舒服得眯起了眼睛'
      icon = reach > 0.73 ? heart : ''
    }
    if (mode === 'feed') {
      const turn = phase(0, 0.9) * (1 - s(1.65, 2.29))
      reach = phase(0, 1.26) * (1 - s(1.68, 2.481))
      angle -= 0.526 * turn
      x = -0.079 * turn
      pose.sniff = 0.158 * turn
    }
    if (mode === 'feed' || mode === 'forage') {
      const biteAt = mode === 'feed' ? 1.62 : 2.68
      const chew = a - biteAt
      pose.bite = phase(biteAt - 0.34, biteAt + 0.08) * (1 - s(biteAt + 2.45, biteAt + 2.84))
      snack = mode === 'feed' && chew < 0 && reach > 0.05
      const tuck = stash ? smooth(chew, 1.54, 2.38) : 0
      pose.foodSize = chew >= 0 ? exit * (1 - smooth(chew, stash ? 1.56 : 0.34, 2.38)) : 0
      pose.tuck = cheek * tuck * pose.bite
      pose.tilt = 0.12 * pose.tuck
      if (stash && tuck > 0 && !ending) {
        stored = MathUtils.lerp(startPouch, 1, tuck)
        storedAt = t
      }
      icon = chew < 0 ? '!' : chew > 2.38 ? heart : ''
      msg =
        chew < 0
          ? auto
            ? '溜到食盆边，挑一颗瓜子'
            : '嗅嗅，是瓜子！'
          : chew < 1.68
            ? '抱紧瓜子，咔嚓咔嚓'
            : stash
              ? '把瓜子塞进颊囊，留着慢慢吃'
              : '嚼一嚼，吃得干干净净'
    }
    if (mode === 'hold') {
      trip = route.update(dt, isXR, contact, ending, lost)
      if (trip.done) {
        enter(queue || 'idle')
        return update(0, isXR, mobile)
      }
      const { pos, phase: step } = trip
      stage = step
      x = pos.x
      z = pos.z
      Object.assign(pose, trip.pose)
      pose.lift = pos.y
      angle = trip.angle
      msg = trip.caption
      reach = smooth(a, 0, 1.15) * (step === 'home' ? 1 - smooth(trip.age, 0, 0.55) : 1)
      icon = ''
      settled = trip.onHand
      if (trip.onHand && !trip.returning) {
        const motion = palmActivity(trip.age, pose)
        handPose = motion.id
        msg = motion.caption
        icon = motion.id === 'nap' ? 'Zzz' : motion.id === 'rest' ? heart : ''
        if (t - cuddle < 1.8) {
          const k = smooth(t - cuddle, 0, 0.25) * (1 - smooth(t - cuddle, 1.34, 1.8))
          pose.joy = k
          pose.tilt = 0.23 * k
          pose.wash = pose.sleep = 0
          handPose = 'nuzzle'
          icon = heart
          msg = '蹭蹭你的手指'
        }
      }
    }
    if (mode === 'sleep') {
      let k = auto ? phase(1.65, 3.01) : phase(0, 1.26)
      pose.sleep = k
      pose.low = (pose.low || 0) + k * 0.61
      angle -= 0.59 * k
      icon = 'Zzz'
      msg = auto ? '靠在窝边，打个小盹' : '栗子睡着了，轻点唤醒'
    }
    if (mode === 'wheel') {
      let f = phase(0, 1.56)
      const on = smooth(f, 0.71, 1)
      x = track.x * f - 0.16 * on
      z = track.z * f + 0.236 * on
      pose.lift = 0.497 * on
      pose.low = 0.843 * f
      const pace = 0.86 + 0.14 * Math.sin(a * 2.1)
      pose.walk = Math.min(1, f * 3) * pace
      pose.stride = 16 * a - 0.95 * Math.cos(a * 2.1)
      angle += f * ((ending ? -0.34 : 2.8) * (1 - on) + 1.297 * on)
      ride.hoop.rotation.z -= dt * 3.56 * on * pace
      msg = auto ? '' : '哒哒哒，跑起来啦'
      icon = ''
    }
    pose.pouch = stored
    pose.cheek = cheek
    const data = document.body.dataset
    const full = stored > 0.72 ? 'full' : ''
    if (data.pouch !== full) data.pouch = full
    if (data.phase !== stage) data.phase = stage
    if (data.palm !== handPose) data.palm = handPose
    if (ending && mode !== 'hold') msg = ''
    pet.pivot.position.set(x, 0, z)
    pet.root.scale.setScalar(mode === 'wheel' ? 1 - 0.124 * phase(0.784, 1.55) : 1)
    const diff = angle - pet.root.rotation.y
    pet.root.rotation.y += MathUtils.clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 9, dt * 9)
    pet.pose(t, pose)
    pet.ground.visible = !trip?.onHand
    if (!isXR)
      person.pose(
        t,
        trip?.palm || { x, z },
        mode,
        reach,
        mobile ? -1.785 : -2.074,
        trip?.palm.y ?? pose.lift ?? 0,
        snack,
      )
    if (bubble !== icon) {
      $('bubble').innerHTML = icon
      bubble = icon
    }
    if (caption !== msg) {
      $('caption').textContent = msg
      caption = msg
    }
    return {
      mode,
      reach,
      lift: pose.lift || 0,
      snack,
      onHand: trip?.onHand,
      travel: trip && (!trip.onHand || trip.returning) ? msg : '',
      stage,
      handPose,
      auto,
      caption: msg,
    }
  }
  return {
    act,
    interest,
    update,
    hand(point) {
      contact = point?.clone() || null
    },
    disconnect() {
      lost = true
      finish('idle')
    },
    get settled() {
      return settled
    },
    get natural() {
      return auto
    },
    get mode() {
      return mode
    },
    reset: () => {
      attention = 0
      stored = meals = 0
      schedule = routine()
      enter('idle')
    },
  }
}
