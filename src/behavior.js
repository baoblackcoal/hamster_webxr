import { front } from './platform'
import { temperament } from './mood'
import { nest } from './nest'
import { Vector3, MathUtils } from 'three'
import { stock } from './stock'
import { journey } from './journey'
import { routine, palmActivity, lookAround, lookoutDuration } from './habits'
import { track } from './room'
import { active, $ } from './ui'
import { foods } from './food'
import { play, soundtrack } from './audio'
import { chooseSide, pouchLoads } from './pouches'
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
  dig: 6.3,
  chase: 1.96,
  decline: 2.45,
  sniff: 4.5,
  feed: 5.3,
  pet: 3.8,
  wheel: 10,
  hold: Infinity,
  carry: Infinity,
  return: 1.38,
  sleep: Infinity,
}
export function behavior(pet, person, env) {
  const { ride, home, soil, flowers } = env
  const mood = temperament()
  let placed = false,
    nibble = false,
    visits = 0
  function zone() {
    if (den.inside(carried)) return 'door'
    if (
      carried.y < 3.1 &&
      Math.abs(carried.x - track.x) < 1.41 &&
      Math.abs(carried.z - track.z) < 1.13
    )
      return 'rim'
    if (
      carried.y < 2.35 &&
      Math.hypot(carried.x - soil.root.position.x, carried.z - soil.root.position.z) < 1.18
    )
      return 'pot'
    return 'grab'
  }
  const den = nest(home),
    carried = new Vector3(),
    released = new Vector3()
  let supplies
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
    nextSide = 0,
    stash = false,
    transition = null,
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
  let meal = 'feed',
    nextFood = 'feed',
    direct = false,
    nextDirect = false,
    care = '',
    careAt = 0
  const seeds = []
  let noticedAt = -Infinity
  function approach() {
    if (ending || supplies.held || mood.angry || flowers.swooping || clock - noticedAt < 5) return
    if (['idle', 'roam', 'sniff'].includes(mode)) noticedAt = clock
  }
  let loads = pouchLoads(seeds)
  // 以入嘴或取出的瞬间为准记账。换动作只会中断手势，已入嘴的瓜子仍留在原侧。
  function transfer(side, duration) {
    const before = loads
    if (side) seeds.push(side)
    else seeds.pop()
    loads = pouchLoads(seeds)
    transition = { before, at: clock, duration }
  }
  function prepareFood(kind, side = 0) {
    supplies.start(kind)
    mood.comfort(true)
    meal = kind
    cheek = kind === 'feed' ? chooseSide(seeds, side) : 0
    stash = !!cheek
    startPouch = seeds.length
  }
  function enter(id, natural = false, start = null) {
    noticedAt = -Infinity
    supplies?.finish()
    if (id !== 'feed') supplies?.cancel()
    care = ''
    cuddle = -10
    direct = id === 'feed' && nextDirect
    nextDirect = false
    elapsed = 0
    mode = id
    settled = false
    queue = ''
    ending = false
    auto = natural
    placed = !!start && ['dig', 'wheel', 'decline'].includes(id)
    if (id === 'cache' || id === 'sleep') {
      startPouch = seeds.length
      cheek = seeds.at(-1) || 0
    }
    if (id === 'sleep') {
      den.begin(start)
      nibble = seeds.length > 0 && (visits++ % 2 === 0 || Math.random() < 0.65)
    }
    if (id === 'idle') wait = natural ? 1.2 + Math.random() * 1.6 : 5.6
    if (id === 'roam') {
      roamX = -0.65 + Math.random() * 1.03
      roamZ = front - 1.45 + Math.random() * 0.35
    }
    if (id === 'hold') {
      route = journey()
      contact = null
      lost = false
    }
    if (id === 'feed') prepareFood(nextFood, nextSide)
    if (id === 'forage') prepareFood('feed')
    document.body.dataset.phase = ''
    document.body.dataset.activity = natural ? 'auto' : 'manual'
    active(id)
    document.body.dataset.action = id
  }
  function finish(next) {
    queue = next
    if (ending) return
    if (mode === 'sleep') den.wake()
    release = elapsed
    ending = true
  }
  function act(id, byHand = false, item = null, side = 0) {
    if (mode === 'carry') return
    if (id === 'soil') {
      if (!soil.full || mode === 'dig') {
        soil.fill()
        return
      }
      id = 'dig'
    }
    if (id === 'pet' && mode === 'hold') mood.comfort()
    const kind = foods[id] ? id : null
    if (kind) {
      if (mode === 'hold' && !settled && !ending) return
      if (byHand) item = supplies.held
      if (item ? item !== supplies.held && !supplies.free(item) : !supplies.available(kind)) return
      supplies.reserve(kind, item)
    } else supplies.cancel()
    if (mode === 'hold' && !ending && (kind || id === 'sleep' || id === 'pet')) {
      if (!settled) return
      supplies.finish()
      careAt = clock
      cuddle = -10
      if (kind) {
        prepareFood(kind, side)
        care = 'feed'
      } else if (id === 'sleep' || care === 'sleep') care = care === 'sleep' ? 'wake' : 'sleep'
      else {
        care = ''
        cuddle = clock
      }
      play(care === 'wake' ? 'idle' : id)
      active(mode, care)
      return
    }
    if (kind) {
      nextSide = side
      nextFood = kind
      nextDirect = byHand
      id = 'feed'
      if (mode === 'feed') {
        enter('feed')
        return
      }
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
    // 观望期间停在当前位置。接到喂食、抚摸等指令时立即让出控制权。
    const watching = !ending && clock - noticedAt < lookoutDuration
    if (!watching) elapsed += dt
    attention = Math.max(0, attention - dt)
    const t = clock,
      u = elapsed,
      s = (a, b) => smooth(u, a, b)
    if (dt > 0) {
      const play = mode === 'idle' && !watching && !ending && mood.playful && !supplies.held
      const leap = flowers.update(clock, dt, play)
      if (leap) {
        enter('chase', true)
        return update(0, isXR, mobile)
      }
    }
    const max = mode === 'idle' ? wait : auto && mode === 'sleep' ? 9.5 : intervals[mode],
      fade =
        mode === 'wheel'
          ? 1.55
          : mode === 'sleep'
            ? 2.36
            : mode === 'hold'
              ? Infinity
              : ['forage', 'cache', 'roam'].includes(mode)
                ? 1.28
                : 0.85
    if (!ending && Number.isFinite(max) && u > max - fade && mode !== 'idle') finish('')
    if (mode === 'idle' && u > max && !supplies.held && !flowers.swooping) {
      if (!schedule.length) schedule = routine()
      let next = schedule.shift()
      if (next === 'forage' && !supplies.available('feed')) next = 'sniff'
      if (next === 'wheel' && !mood.playful) next = 'stretch'
      // 第一次只找到一颗时，留到回窝休息再吃。多出的瓜子可以埋起来。
      if (next === 'cache' && (!seeds.length || (seeds.length === 1 && visits % 2 === 0)))
        next = 'sniff'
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
    const pose = { kind: 'feed' }
    let trip = null,
      handPose = '',
      stage = ''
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
      if (flowers.swooping) {
        const b = flowers.insect.position
        pose.turn = MathUtils.clamp(Math.atan2(b.x, Math.max(0.5, b.z)), -0.62, 0.62)
        pose.gaze = -0.34
        icon = '?'
      }
      pose.sniff = 0.13 * interest + 0.21 * Math.max(0, Math.sin(t * 2.34)) ** 5
    }
    if (mode === 'sniff') {
      const f = phase(0, 0.78)
      x = f * 0.55 * Math.sin(a * 0.82)
      z = f * 0.4
      pose.low = f * 0.84
      pose.walk = f * Math.abs(Math.cos(a * 0.82))
      pose.sniff = f * (0.37 + 0.11 * Math.sin(10 * t))
      angle += f * 0.47 * Math.cos(a * 0.94)
      icon = '?'
    }
    if (mode === 'chase') {
      const p = MathUtils.clamp((a - 0.2) / 0.79, 0, 1)
      const leap = 4 * p * (1 - p)
      pose.crouch = s(0, 0.16) * (1 - s(0.16, 0.31)) + s(0.86, 1) * (1 - s(1, 1.29))
      pose.lift = leap * 0.79
      pose.jump = leap
      pose.catchFly = leap
      pose.gaze = -0.44 * phase(0, 0.24)
      pose.turn = 0.31 * flowers.insect.position.x * exit
      z = 0.42 * p * exit
      angle = flowers.insect.position.x * 0.31 * exit
      pose.walk = p === 1 ? Math.sin(Math.PI * exit) : 0
      icon = '!'
      msg = '扑一下！蝴蝶飞走啦'
    }
    if (mode === 'dig') {
      const target = soil.root.position
      const f = placed ? exit : phase(0, 1.31)
      const scooping = phase(placed ? 0.42 : 1.47, placed ? 0.76 : 1.86)
      const approach = placed ? 1 - s(0, 0.44) : 0
      x = target.x * f + (carried.x - target.x) * approach
      z = (target.z - 0.23) * f + (carried.z - target.z + 0.23) * approach
      pose.lift =
        soil.height * f + 0.32 * Math.sin(Math.PI * f) + (carried.y - soil.height) * approach
      pose.low = 0.79 * scooping
      pose.dig = scooping
      pose.soil = true
      pose.walk = Math.sin(Math.PI * f)
      pose.sniff = 0.26 * scooping
      angle = ending ? 2.34 : f < 0.88 ? -0.76 : -0.14 + 0.19 * Math.sin(t * 2)
      stage = 'dig'
      icon = ''
      msg = '小爪子刨呀刨'
    }
    if (mode === 'wash') {
      pose.wash = phase(0, 0.41)
      pose.tilt = 0.094 * Math.sin(t * 7)
      icon = '♫'
    }
    if (mode === 'roam') {
      const p = phase(0, 1.43),
        q = phase(2.32, 4.16)
      x = roamX * p + (1.21 - roamX) * q
      z = roamZ * p - 0.22 * q
      const moving = ending
        ? Math.sin(Math.PI * exit)
        : Math.max(Math.sin(Math.PI * s(0, 1.43)), Math.sin(Math.PI * s(2.32, 4.16)))
      pose.walk = Math.min(1, moving * 1.65)
      pose.low = 0.65 * pose.walk + 0.25 * exit
      pose.sniff = 0.36 * (1 - pose.walk) * exit
      angle +=
        exit *
        (ending
          ? Math.atan2(-x, -z)
          : Math.atan2(roamX, roamZ) + 1.85 * s(1.65, 2.6) - 1.7 * s(4.1, 5.2))
      icon = ''
    }
    if (mode === 'stretch') {
      pose.stretch = phase(0, 1.1)
      pose.yawn = phase(0.26, 1.2)
      pose.gaze = -0.28 * pose.stretch
      icon = ''
    }
    if (mode === 'cache' || mode === 'forage') {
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
        pose.tuck = cheek * pose.bite * (1 - s(2.56, 3.36))
        if (!ending && a >= 2.56 && seeds.length === startPouch) transfer(0, 0.8)
        msg = '在窝边刨个小坑，藏好瓜子'
      }
      icon = ''
    }
    if (mode === 'pet') {
      if (!ending && a >= 1.28 && a - dt < 1.28) mood.comfort()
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
    if (mode === 'feed' && !direct) {
      const turn = phase(0, 0.9) * (1 - s(1.65, 2.29))
      reach = phase(0, 1.26) * (1 - s(1.68, 2.481))
      angle -= 0.526 * turn
      x = -0.079 * turn
      pose.sniff = 0.158 * turn
    }
    function eat(chew, weight) {
      if (chew >= 2.84) supplies.finish()
      const water = meal === 'water'
      pose.kind = meal
      pose.bite = weight * smooth(chew, -0.34, 0.08) * (1 - smooth(chew, 2.45, 2.84))
      // 先嗑壳，再送到嘴角。瓜子完全入嘴前，两个颊囊都保持原状。
      const inside = 2.12
      const tuck = stash ? smooth(chew, 1.68, inside) : 0
      pose.foodSize =
        chew < 0
          ? 0
          : weight *
            (1 - (stash ? smooth(chew, 1.84, inside) : smooth(chew, water ? 2.08 : 0.54, 2.38)))
      pose.tuck = cheek * tuck * pose.bite
      if (stash && !ending && tuck === 1 && seeds.length === startPouch) transfer(cheek, 0.46)
      if (stash) pose.press = smooth(chew, inside, 2.58)
      pose.tilt = 0.12 * pose.tuck
      if (water) pose.gaze = pose.bite * (0.094 + 0.082 * Math.sin(chew * 15))
      icon = chew < 0 ? '!' : chew > 2.38 ? heart : ''
      msg =
        chew < 0
          ? auto
            ? '溜到食盆边，挑一颗瓜子'
            : '嗅嗅，是' + foods[meal] + '！'
          : water
            ? '捧着小水杯，咕嘟咕嘟'
            : chew < 1.68
              ? {
                  feed: '抱紧瓜子，咔嚓咔嚓',
                  carrot: '啃一口脆脆的胡萝卜',
                  cabbage: '抱着白菜，先咬一口叶尖',
                }[meal]
              : stash
                ? '把瓜子塞进颊囊，留着慢慢吃'
                : '嚼一嚼，吃得干干净净'
    }
    if (mode === 'feed' || mode === 'forage') {
      const chew = a - (mode === 'forage' ? 2.68 : direct ? 0 : 1.62)
      snack = mode === 'feed' && chew < 0 && reach > 0.05
      eat(chew, exit)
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
        const age = t - careAt
        if ((care === 'feed' && age > 2.94) || (care === 'wake' && age > 1.15)) {
          care = ''
          active(mode)
        }
        if (care === 'feed') {
          handPose = 'feed'
          eat(age, 1)
        } else if (care === 'sleep' || care === 'wake') {
          const asleep = care === 'sleep'
          const k = asleep ? smooth(age, 0.25, 1.8) : 1 - smooth(age, 0, 0.8)
          handPose = care
          pose.yawn = asleep ? smooth(age, 0, 0.46) * (1 - smooth(age, 0.65, 1.14)) : 0
          pose.sleep = k
          pose.low = 0.56 * k
          const sway = Math.sin(age * 4) * Math.exp(-age * 0.65)
          pose.tilt = 0.085 * sway
          if (!isXR && asleep) {
            pose.lift += 0.068 * sway
            x += 0.068 * sway
          }
          pose.stretch = asleep ? 0 : 0.55 * Math.sin(age * 2.7)
          icon = asleep ? 'Zzz' : heart
          msg = asleep
            ? age < 1.6
              ? '轻轻摇一摇，打个哈欠'
              : '窝在掌心睡着了，轻触唤醒'
            : '伸个懒腰，醒啦'
        } else {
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
    }
    if (mode === 'carry' || mode === 'return') {
      const moving = mode === 'return'
      const p = moving ? smooth(a, 0.32, 1.36) : 0
      x = carried.x * (1 - p)
      z = carried.z * (1 - p)
      pose.lift = carried.y * (moving ? 1 - smooth(a, 0, 0.32) : 1)
      pose.walk = Math.sin(Math.PI * p)
      pose.low = moving ? pose.walk * 0.68 : 0.16
      pose.feel = moving ? 0 : 0.56
      if (moving && p < 0.92) angle = Math.atan2(-carried.x, -carried.z)
      icon = ''
      stage = moving ? 'return' : zone()
      msg =
        {
          return: '跑回垫子',
          door: '松手让栗子进窝',
          rim: '松手看看栗子想不想跑',
          pot: '松手让栗子刨土',
        }[stage] || '放到睡屋、跑轮或土盆试试'
    }
    if (mode === 'sleep') {
      const bed = den.update(a, ending ? a - release : null, pose)
      x = bed.position.x
      z = bed.position.z
      angle = bed.angle
      icon = bed.rest > 0.56 ? 'Zzz' : ''
      msg = bed.caption
      stage = ending ? 'leaving' : bed.rest > 0.6 ? 'nest' : 'entering'
      if (nibble && !ending && a > 3.4 && a < 6.88) {
        const chew = a - 3.4
        const sit = smooth(chew, 0, 0.57) * (1 - smooth(chew, 2.81, 3.48))
        const extract = smooth(chew, 0.39, 1.05)
        pose.sleep *= 1 - sit
        pose.low *= 1 - 0.91 * sit
        pose.bite = sit
        pose.kind = 'feed'
        pose.tuck = cheek * sit * (1 - extract)
        pose.foodSize = smooth(chew, 0.44, 0.89) * (1 - smooth(chew, 1.34, 2.74))
        if (chew >= 0.44 && seeds.length === startPouch) transfer(0, 0.61)
        stage = 'nest-snack'
        icon = ''
        msg = chew < 1 ? '从颊囊里掏出瓜子' : '在棉花窝里慢慢嗑瓜子'
      }
    }
    if (mode === 'decline') {
      const back = s(0.93, 2.25)
      x = carried.x * (1 - back)
      z = carried.z * (1 - back)
      pose.lift = (carried.y * (1 - s(0, 0.45)) + 0.51 * s(0, 0.45)) * (1 - back)
      pose.turn = 0.49 * Math.sin(a * 12) * (1 - back)
      pose.walk = Math.sin(Math.PI * back)
      angle = -0.25
      stage = 'decline'
      icon = '…'
      msg = mood.angry ? '先别抱我啦' : '不想跑，歇一会儿'
    }
    if (mode === 'wheel') {
      const settle = placed ? 1 - s(0, 0.5) : 0
      let f = placed ? exit : phase(0, 1.56)
      const on = smooth(f, 0.71, 1)
      x = track.x * f - 0.16 * on
      z = track.z * f + 0.236 * on
      x += (carried.x - x) * settle
      z += (carried.z - z) * settle
      pose.lift = 0.497 * on * (1 - settle) + carried.y * settle
      pose.low = 0.843 * f
      const pace = 0.86 + 0.14 * Math.sin(a * 2.1)
      pose.walk = Math.min(1, f * 3) * pace
      pose.stride = 16 * a - 0.95 * Math.cos(a * 2.1)
      angle += f * ((ending ? -0.34 : 2.8) * (1 - on) + 1.297 * on)
      pose.wheel = on * pace * (1 - settle)
      ride.hoop.rotation.z -= dt * 3.56 * pose.wheel
      msg = auto ? '' : '哒哒哒，跑起来啦'
      icon = ''
    }
    if (mode === 'hold' && ending) supplies.finish()
    if (watching) {
      stage = lookAround(clock - noticedAt, pose)
      angle += Math.atan2(-Math.sin(angle), Math.cos(angle)) * pose.lookout
      icon = ''
      msg = stage === 'up' ? '是你呀！' : '竖起耳朵，听听谁来了'
    }
    soil.update(dt, pose.soil ? pose.dig : 0)
    if (soil.filling) msg = '添上蓬松的新土啦'
    const feeling = mood.tick(dt, pose)
    if (feeling !== document.body.dataset.mood) {
      document.body.dataset.mood = feeling
      $('mood').textContent = feeling
    }
    if (feeling === '生气' && mode === 'idle') {
      icon = '！'
      msg = '让我自己待一会儿吧'
    }
    supplies.update()
    soundtrack(pose)
    pose.cheeks = loads
    if (transition) {
      const fraction = smooth(clock - transition.at, 0, transition.duration)
      pose.cheeks = loads.map((load, i) => MathUtils.lerp(transition.before[i], load, fraction))
      if (fraction === 1) transition = null
    }
    const data = document.body.dataset
    const food = pose.bite > 0.05 ? pose.kind : ''
    if (data.food !== food) data.food = food
    const sleeping = pose.sleep > 0.6 ? 'yes' : ''
    if (data.sleeping !== sleeping) data.sleeping = sleeping
    const full = seeds.length ? 'full' : ''
    const count = String(seeds.length)
    if (data.stored !== count) data.stored = count
    if (data.pouch !== full) data.pouch = full
    if (data.phase !== stage) data.phase = stage
    if (data.palm !== handPose) data.palm = handPose
    if (ending && mode !== 'hold' && mode !== 'decline') msg = ''
    pet.pivot.position.set(x, 0, z)
    pet.root.scale.setScalar(mode === 'wheel' ? 1 - 0.124 * phase(0.784, 1.55) : 1)
    const diff = angle - pet.root.rotation.y
    pet.root.rotation.y += MathUtils.clamp(
      Math.atan2(Math.sin(diff), Math.cos(diff)),
      -dt * 9,
      dt * 9,
    )
    pet.pose(t, pose)
    pet.ground.visible = !trip?.onHand && mode !== 'sleep' && mode !== 'carry'
    if (!isXR)
      person.pose(
        t,
        trip?.onHand ? { x, z } : trip?.palm || { x, z },
        mode,
        reach,
        mobile ? -1.785 : -2.074,
        trip?.onHand ? pose.lift : (trip?.palm.y ?? pose.lift ?? 0),
        snack && meal,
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
      lookout: pose.lookout || 0,
      reach,
      lift: pose.lift || 0,
      snack: snack && meal,
      mood: feeling,
      stock: supplies.labels,
      sleeping: pose.sleep > 0.6,
      care,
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
    grab() {
      if (mode === 'carry' || mode === 'sleep' || (mode === 'hold' && !settled)) return false
      carried.copy(pet.pivot.position).add(pet.root.position)
      released.copy(carried)
      mood.grab()
      enter('carry')
      return true
    },
    move(point) {
      if (mode !== 'carry') return
      carried.copy(point)
      carried.y = Math.max(0, point.y)
    },
    drop({ cancel = false, tap = false } = {}) {
      if (mode !== 'carry') return
      const where = zone()
      if (!cancel && where === 'rim') enter(mood.wantsWheel() ? 'wheel' : 'decline', false, carried)
      else if (!cancel && where === 'pot') enter('dig', false, carried)
      else if (!cancel && where === 'door') {
        enter('sleep', false, carried)
        play('sleep')
      } else if (!cancel && tap && released.length() < 0.4 && carried.distanceTo(released) < 0.63)
        enter('hold')
      else enter('return')
    },
    initStock() {
      supplies = stock(env)
    },
    get supplies() {
      return supplies
    },
    interest,
    approach,
    update,
    hand(point) {
      contact = point?.clone() || null
    },
    disconnect() {
      lost = true
      finish('idle')
    },
    get sleeping() {
      return mode === 'sleep' || care === 'sleep'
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
      schedule = routine()
      enter('idle')
    },
  }
}
