import {
  dreams,
  nextSteps,
  performances,
  activities,
  stepName,
  wishesFor,
} from '../../shared/garden-life.js'
import { gardenLife } from './life'
import { decisionLanes, nextDecision, startDecision, saveCadence, restoreCadence } from './cadence'
import { progressPanel } from './progress'
import { durations, modelSession, timeLabel } from './session'
import { gestures } from './gestures'
import { intentions } from './intent'
import { xrDisplay } from './xr-display'
import { director } from './director'
import { senses } from './senses'
import { vision } from '../vision/eyes'
import { endpoint as visionEndpoint } from '../vision/endpoint'
import { $ } from '../ui'
import { join } from './room'
import { twilight } from './light'

const reflex = {
  turn: '转头看',
  pause: '停下细听',
  wipe: '擦擦脸',
  relax: '伸展放松',
  hurry: '加快脚步',
  lean: '蹭蹭手心',
  listen: '歪头听',
  nose: '嗅一嗅',
  blink: '眯眯眼',
  shy: '躲个猫猫',
  bounce: '开心点头',
}
const wishes = {
  forage: '去找吃的',
  greet: '踮脚问好',
  sniff: '闻一闻',
  wash: '洗洗脸',
  stretch: '伸懒腰',
  wheel: '跑轮',
  dig: '挖宝',
  sleep: '回窝做梦',
  roam: '散步',
  cache: '藏粮',
  watch: '陪你发呆',
}
const data = document.body.dataset
const endpoint = visionEndpoint && '/api/vision'
function failureMessage(error) {
  if (error.name === 'AbortError' || error.name === 'TimeoutError') return '连接超时'
  switch (error.message) {
    case '429':
      return '请求限流'
    case '400':
      return '画面无效'
    case '403':
      return '访问受限'
    case '503':
      return '服务未就绪'
    case '502':
      return '服务异常'
    case 'goal':
    case 'action':
      return '回复无效'
    default:
      return '网络异常'
  }
}
function retryLabel(lane) {
  const seconds = Math.ceil((lane.next - performance.now()) / 1000)
  return lane.failure + (seconds > 0 ? ' · ' + seconds + '秒后重试' : ' · 等待重试')
}
export function createGarden(ctx) {
  const { renderer, game, scene, world, pet } = ctx
  const sparks = twilight(ctx)
  const camera = director(ctx)
  renderer.xr.addEventListener('sessionstart', camera.hide)
  const eyes = vision(renderer, scene, pet, true)
  const monitor = xrDisplay(scene, eyes.textures)
  const perception = senses(ctx, record)
  const mission = intentions(game, perception)
  const life = gardenLife()
  const renderProgress = progressPanel($('task-progress'))
  const timer = modelSession()
  const motion = gestures(game, life)
  const memory = ['arrive']
  const lanes = decisionLanes()
  let greetingUntil = 0
  let enabled = !!endpoint,
    plan = 'watch',
    reaction = '',
    seen = -Infinity,
    full = 15,
    bond = 18,
    until = 0,
    line = '',
    lastVisit = -10000,
    prev = '',
    lastSnack = '',
    version = 0
  function say(text, ms = 3100) {
    line = text
    until = performance.now() + ms
  }
  function pause(keepCadence = false) {
    version++
    mission.clear()
    motion.cancel()
    life.cancel()
    reaction = ''
    data.goalPhase = data.goalTarget = ''
    data.fast = 'waiting'
    data.slow = life.wish ? 'ready' : 'waiting'
    if (enabled) {
      $('wish').textContent = dreams[life.wish] || '想一想'
      $('reflex').textContent = '观察中'
    }
    for (const lane of Object.values(lanes)) {
      if (lane === lanes.slow && lane.controller)
        lane.next = Math.min(lane.next, performance.now() + 3500)
      lane.controller?.abort()
      if (lane === lanes.fast && keepCadence !== true) expedite(lane, performance.now())
    }
    if (lanes.slow.failure) data.slow = 'error'
    if (lanes.fast.failure) data.fast = 'error'
  }
  renderer.xr.addEventListener('sessionstart', pause)
  renderer.xr.addEventListener('sessionend', pause)
  function expedite(lane, time) {
    if (lane.backoff > time) return
    lane.next = Math.min(lane.next, Math.max(time, (lane.last ?? -Infinity) + lane.min))
  }
  function record(id) {
    memory.push(id)
    if (memory.length > 8) memory.shift()
    if (id === 'wave') greetingUntil = performance.now() + 3600
    if (id === 'grab') bond = Math.max(0, bond - 8)
    if (id === 'pet' || id === 'wave') bond = Math.min(100, bond + (id === 'pet' ? 12 : 4))
  }
  const act = game.act,
    grab = game.grab,
    approach = game.approach,
    drop = game.drop
  game.onMeal((kind, slot) => {
    life.meal(kind, slot)
    if (kind !== 'water') {
      full = Math.min(100, full + (kind === 'feed' ? 19 : 25))
      bond = Math.min(100, bond + 5)
      if (kind === 'feed' && life.wish === 'hungry' && game.mode !== 'sleep')
        say(
          life.complete
            ? '饱啦，擦擦小胡子！'
            : life.tally === '2/3'
              ? '还差一颗，我自己找！'
              : '咔嚓！再去找一颗',
        )
      else if (kind === lastSnack && game.mode !== 'sleep') say('又是这个味道，我记得！')
      lastSnack = kind
    }
  })
  function bothered(amount) {
    if (life.disturb(amount)) {
      pause()
      motion.protest()
      say(life.upset === 2 ? '先别碰我啦！' : '让我自己待一会儿吧', 2200)
    }
    return !!life.upset
  }
  function action(id, ...args) {
    if (id.startsWith('refill-')) {
      const slots = act(id)
      life.restock(slots)
      if (slots.length) {
        expedite(lanes.fast, performance.now())
        say(id === 'refill-water' ? '水杯满啦！' : '谢谢你，闻到香味啦！', 1800)
      }
      return slots
    }
    if (
      ['feed', 'carrot', 'cabbage', 'water'].includes(id) &&
      !args[0] &&
      !game.supplies.available(id)
    )
      return false
    const release = id === 'hold' && game.mode === 'hold'
    if (!release && life.upset && !['wave', 'pet', 'hold'].includes(id)) return false
    if (
      !release &&
      id !== 'sleep' &&
      !game.sleeping &&
      (life.upset || ['wave', 'pet', 'hold'].includes(id))
    ) {
      if (bothered(id === 'hold' ? 0.7 : 1)) return false
    }
    if (id === 'feed' && life.wish === 'balance' && !life.complete) {
      bothered(0.9)
      game.express('shy')
      say('先不吃瓜子啦，想喝水或咬口菜')
      return false
    }
    if (id === 'wave') {
      record(id)
      if (game.sleeping) return say('嘘，栗子的小胡子在做梦呢')
      camera.welcome()
      game.greet()
      approach()
      game.interest(0, -0.85)
      game.express(bond > 43 ? 'lean' : 'listen')
      return say(
        bond > 43
          ? '我认得这双手！'
          : memory.filter((x) => x === 'wave').length > 1
            ? '这次换我跟你打招呼！'
            : '咦，是在叫我吗？',
      )
    }
    if (['carrot', 'feed', 'cabbage'].includes(id) && full >= 91) {
      game.express('shy')
      say('肚子圆滚滚，给我一口水吧')
      return false
    }
    if (game.mode === 'hold' && id === 'wheel') {
      say('先让我回到垫子上吧')
      return
    }
    if (game.mode === 'carry' || (game.mode === 'hold' && !game.settled && id !== 'hold')) return
    if (id === 'water' && full > 66) say('正好有点渴，谢谢你！')
    if (id === 'pet' && bond > 44 && !game.sleeping) say('还是你摸得最舒服…')
    if (id === 'sleep' && !game.sleeping) {
      if (game.mode === 'hold') say(bond > 42 ? '你手心的味道，我记得…' : '手心暖暖的，晚安…')
      else if (game.memoir().length) say('带着我的小零食回窝啦')
    }
    if (id === 'wheel' && game.mode !== 'wheel' && data.mood === '困倦') {
      game.express('shy')
      return say('让我歇会儿，再陪你跑')
    }
    record(id)
    pause()
    act(id, ...args)
  }
  // 仅本次同房保留，不保存任何孩子身份。
  const room = join(
    ctx,
    action,
    () => {
      pause(true)
      refreshTimer()
    },
    {
      read: () => ({
        bond,
        full,
        events: memory,
        plan,
        reaction,
        lastSnack,
        enabled,
        timer: timer.save(),
        life: life.save(),
        cadence: saveCadence(lanes, performance.now()),
      }),
      restore: (m) => {
        if (
          !m ||
          !Number.isFinite(m.bond) ||
          !Number.isFinite(m.full) ||
          !Array.isArray(m.events) ||
          !m.events.every((x) => typeof x === 'string' && x.length < 14)
        )
          return
        memory.splice(0, memory.length, ...m.events.slice(-8))
        bond = Math.max(0, Math.min(100, m.bond))
        full = Math.max(0, Math.min(100, m.full))
        if (Object.hasOwn(wishes, m.plan)) plan = m.plan
        if (Object.hasOwn(reflex, m.reaction)) reaction = m.reaction
        if (['feed', 'cabbage', 'carrot'].includes(m.lastSnack)) lastSnack = m.lastSnack
        life.restore(m.life)
        if (life.upset) motion.protest(life.save().quiet)
        timer.restore(m.timer)
        restoreCadence(lanes, m.cadence, performance.now())
        for (const [kind, lane] of Object.entries(lanes)) {
          data[kind + 'Calls'] = lane.count
          data[kind + 'OK'] = lane.ok
        }
        enabled = !!m.enabled && !!endpoint
      },
    },
  )
  game.act = (id, ...args) => (room.host ? action(id, ...args) : room.request(id))
  game.grab = () => {
    if (!room.host || game.sleeping || game.mode === 'carry' || bothered(1.8) || !grab())
      return false
    pause()
    record('grab')
    return true
  }
  game.drop = (options) => {
    if (room.host) {
      record('drop')
      drop(options)
    }
  }
  let arrived = false
  game.approach = () => {
    if (!arrived) {
      arrived = true
      approach()
      return
    }
    if (!room.host) return
    if (performance.now() - lastVisit > 12000) {
      lastVisit = performance.now()
      record('near')
    }
    if (!renderer.xr.isPresenting && (game.mode === 'idle' || game.mode === 'sniff')) {
      camera.welcome(2600)
      game.greet()
    }
    approach()
  }
  function togglePanel(button, name) {
    const panel = $(button.getAttribute('aria-controls'))
    button.onclick = () => {
      panel.hidden = !panel.hidden
      button.setAttribute('aria-expanded', String(!panel.hidden))
      button.title = (panel.hidden ? '展开' : '收起') + name
      button.setAttribute('aria-label', button.title)
    }
  }
  togglePanel($('settings'), '花园菜单')
  togglePanel($('eyes-toggle'), '栗子的双眼')
  $('close-eyes').onclick = () => {
    $('eyes-toggle').click()
    $('eyes-toggle').focus()
  }
  $('wave').onclick = () => game.act('wave')
  const duration = $('model-duration'),
    toggle = $('timer-toggle'),
    remaining = $('time-left')
  for (const minutes of durations)
    duration.add(new Option(minutes + ' 分钟', String(minutes), minutes === 3, minutes === 3))
  let alarm
  function refreshTimer() {
    const active =
      room.host && enabled && world.visible && (renderer.xr.isPresenting || !document.hidden)
    const left = timer.advance(performance.now(), active)
    if (!active || !left) {
      clearTimeout(alarm)
      alarm = undefined
    } else if (!alarm) {
      alarm = setTimeout(() => {
        alarm = undefined
        refreshTimer()
      }, Math.ceil(left))
    }
    if (room.host && enabled && !left) {
      enabled = false
      pause()
    }
    if (!room.host) timer.restore(room.remoteMind?.timer)
    const running = room.host ? enabled : !!room.remoteMind?.enabled
    const label = timeLabel(timer.left)
    if (remaining.textContent !== label) remaining.textContent = label
    if (duration.value !== String(timer.minutes)) duration.value = String(timer.minutes)
    const command = !room.host
      ? '同步'
      : !endpoint
        ? '离线'
        : running
          ? '暂停'
          : timer.left
            ? '继续'
            : '再来'
    if (toggle.textContent !== command) {
      toggle.textContent = command
      toggle.dataset.restart = String(!timer.left)
    }
    if (toggle.disabled !== (!room.host || !endpoint))
      toggle.disabled = duration.disabled = !room.host || !endpoint
    const state = !endpoint ? 'offline' : !timer.left ? 'ended' : running ? 'running' : 'paused'
    if (data.timer !== state) data.timer = state
  }
  duration.onchange = () => {
    if (!room.host || !endpoint) return
    const value = Number(duration.value)
    refreshTimer()
    timer.select(value)
    clearTimeout(alarm)
    alarm = undefined
    refreshTimer()
    status()
  }
  function status() {
    const label = !room.host
      ? '同步中'
      : !enabled
        ? !endpoint
          ? '本地陪伴'
          : timer.left
            ? '双模型已暂停'
            : '本轮已结束'
        : data.slow === 'error' || data.fast === 'error'
          ? '双模型重连中'
          : (!lanes.slow.ok && !life.wish) || !lanes.fast.ok
            ? '双模型连接中'
            : '双模型'
    const brain = $('brain')
    if (brain.dataset.status !== label) {
      brain.dataset.status = label
      $('brain').disabled = !room.host || !endpoint
      $('brain').setAttribute('aria-pressed', enabled && room.host)
      brain.title = room.host ? label + ' · 点击暂停或继续' : '另一台设备正在负责决策'
      $('brain').dataset.connecting = String(enabled && label !== '双模型')
      if (room.host) renderProgress(enabled ? life : null)
      if (!enabled && room.host) {
        $('reflex').textContent = endpoint ? (timer.left ? '已暂停' : '本轮已结束') : '本地陪伴'
        $('wish').textContent = '自由活动'
        $('wish').removeAttribute('title')
      }
    }
  }
  toggle.onclick = $('brain').onclick = () => {
    if (!room.host || !endpoint) return
    refreshTimer()
    if (!timer.left) {
      timer.restart()
      for (const [kind, lane] of Object.entries(lanes)) {
        lane.count = lane.ok = 0
        data[kind + 'Calls'] = data[kind + 'OK'] = '0'
      }
    }
    enabled = !enabled
    pause()
    refreshTimer()
    status()
  }
  document.addEventListener('visibilitychange', () => {
    refreshTimer()
    if (document.hidden && !renderer.xr.isPresenting) pause()
  })
  let latest,
    liveFrame,
    watching = false
  function availableFood(reading) {
    return reading.available.filter(
      (t) => t.id !== 'feed' || !life.used(ctx.env.pantry.indexOf(t.item)),
    )
  }
  function neededSupply() {
    const empty = (id) => game.supplies.labels[id] === '已用完'
    if (life.wish === 'hungry' && empty('feed')) return '买瓜子'
    if (life.wish === 'balance' && life.done.includes('run')) {
      const water = !life.done.includes('water'),
        veg = !life.done.includes('veg')
      if ((water && !empty('water')) || (veg && (!empty('carrot') || !empty('cabbage')))) return ''
      if (water) return '倒水'
      if (veg) return '买蔬菜'
    }
    return ''
  }
  function lifePacket(reading) {
    return life.packet(
      [...new Set(availableFood(reading).map((t) => t.id))],
      watching,
      mission.ready,
    )
  }
  function executeStep(key, original) {
    const now = {
      ...original,
      life: lifePacket(latest),
      needs: [liveFrame.energy, bond, Math.round(full)],
      mode: game.mode,
      canCache: game.canCache,
      soil: game.canDig,
    }
    if (
      !mission.ready ||
      original.life.wish !== life.wish ||
      !nextSteps(original).includes(key) ||
      !nextSteps(now).includes(key) ||
      life.upset ||
      liveFrame.sleeping ||
      liveFrame.care ||
      (game.mode !== 'idle' && !liveFrame.onHand)
    )
      return false
    const id = key.replace(/Soft$/, '')
    if (Object.hasOwn(performances, id)) {
      if (!watching) return false
      game.guide(0.5, false)
      motion.begin(id, liveFrame.clock)
      return true
    }
    if (id === 'wait') {
      game.express('listen')
      return true
    }
    const activity = activities[id]
    const candidates = availableFood(latest)
    // 前两颗就近取食，最后一颗优先沿线索走到外圈，随时尊重玩家移动后的实物位置。
    const trail =
      activity === 'forage' && life.wish === 'hungry' && life.done.length === 2
        ? candidates.find(
            (t) =>
              t.id === 'feed' && Math.hypot(t.p.x, t.p.z) > 5.7 && t.item.root.parent === world,
          )
        : null
    const food =
      trail ||
      (activity === 'forage'
        ? candidates.find((t) =>
            id === 'sip'
              ? t.id === 'water'
              : id === 'nibble'
                ? ['carrot', 'cabbage'].includes(t.id)
                : t.id === 'feed',
          )
        : latest.food)
    if (activity === 'forage' && !food) return false
    const request = { ...latest, food, consume: activity === 'forage' && life.wish === 'hungry' }
    if (id === 'butterfly') request.butterfly = latest.target('butterfly')
    if (!mission.assign(activity, request, { ...now, food: food?.id || '' })) return false
    plan = activity
    if (activity === 'forage' && performance.now() >= until)
      say(
        id === 'sip'
          ? '去喝一口水'
          : id === 'nibble'
            ? '这片菜叶脆不脆？'
            : trail
              ? '花丛边还有一颗！'
              : '好香，闻到瓜子了！',
        1600,
      )
    const aim = mission.current.target
    if (aim)
      game.express(
        id === 'smellSeed' ? 'nose' : key.endsWith('Soft') ? 'listen' : 'turn',
        aim.angle,
        aim.pitch,
      )
    return true
  }
  async function think(kind, lane, state, images, reading) {
    const fast = kind === 'fast',
      token = mission.epoch,
      requestVersion = version
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), fast ? 7500 : 15500)
    const now = performance.now()
    lane.controller = controller
    startDecision(lane, now)
    data[kind + 'Calls'] = ++lane.count
    const el = $(lane.id)
    if (fast && data.fast !== 'ready') el.textContent = '观察中'
    data[kind] = 'pending'
    try {
      const companion = {
        ...mission.step().fields,
        life: lifePacket(reading),
        mode: state.mode,
        mood: state.mood,
        stored: game.memoir().length,
        nearby: reading.nearby,
        focus: reading.focus.id,
        food: reading.food?.id || '',
        soil: game.canDig,
        events: memory.slice(),
        plan,
        reaction,
        needs: [state.energy, bond, Math.round(full)],
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          images,
          companion,
          history: [],
          goal: 'patrol',
          space: reading.space,
        }),
      })
      const reply = await response.json().catch(() => null)
      refreshTimer()
      if (requestVersion !== version) return
      if (!response.ok) throw Error(String(response.status))
      const key = fast ? reply?.action : reply?.goal
      if (!key) throw Error(fast ? 'action' : 'goal')
      if (!fast && (!Object.hasOwn(dreams, key) || !wishesFor(companion).includes(key)))
        throw Error('goal')
      lane.failure = ''
      lane.errors = 0
      if (fast) {
        const accepted =
          token === mission.epoch &&
          !life.complete &&
          !latest.interrupt &&
          !game.supplies.held &&
          performance.now() >= greetingUntil &&
          typeof key === 'string' &&
          executeStep(key, companion)
        if (!accepted) {
          data.fast = 'stale'
          el.textContent = '观察中'
          expedite(lane, performance.now())
          return
        }
        reaction = key
        el.textContent = stepName(key)
      } else {
        life.choose(key)
        expedite(lanes.fast, performance.now())
      }
      lane.accepted = performance.now()
      data[kind] = 'ready'
      data[kind + 'OK'] = ++lane.ok
      data[kind + 'Choice'] = key
      el.title = (reply.model || lane.name) + ' · 已回应 ' + lane.ok + ' 次'
    } catch (error) {
      if (requestVersion !== version) return
      data[kind] = 'error'
      lane.failure = failureMessage(error)
      lane.errors = (lane.errors || 0) + 1
      // 首次愿望失败时尽快恢复。已有愿望继续执行，限流期间不因人手靠近提前重发。
      const delay = error.message === '429' ? 30000 : Math.min(30000, 4000 * 2 ** (lane.errors - 1))
      lane.next = lane.backoff = Math.max(
        now + (fast || life.wish ? lane.min : 0),
        performance.now() + delay,
      )
      el.title = lane.name + ' · ' + lane.failure
      el.textContent = retryLabel(lane)
    } finally {
      clearTimeout(timer)
      lane.controller = null
    }
  }
  function showGoal() {
    const task = mission.current
    const name = life.upset ? '想静一静' : dreams[life.wish]
    const phase = task?.phase || ''
    const target = task?.target?.id || ''
    for (const [k, v] of Object.entries({
      goalPhase: phase,
      goalTarget: target,
      wish: life.wish,
      progress: life.tally,
      upset: String(life.upset),
    }))
      if (data[k] !== v) data[k] = v
    if (life.upset) {
      const action =
        { back: '转身回避', scratch: '挥爪、咬合', dash: '快步躲开', frown: '皱起眉头' }[
          data.phase
        ] || '平复心情'
      if ($('reflex').textContent !== action) $('reflex').textContent = action
      if ($('wish').textContent !== name) $('wish').textContent = name
      return
    }
    if (!enabled) return
    if (data.fast === 'error') {
      const label = retryLabel(lanes.fast)
      if ($('reflex').textContent !== label) $('reflex').textContent = label
    } else if (
      life.complete &&
      data.fast === 'ready' &&
      game.mode === 'idle' &&
      !motion.busy &&
      mission.ready
    ) {
      if ($('reflex').textContent !== '歇一歇') $('reflex').textContent = '歇一歇'
    } else if (!life.wish && !life.upset && $('reflex').textContent !== '观察中') {
      $('reflex').textContent = '观察中'
    }
    const text = data.slow === 'error' && !life.upset ? retryLabel(lanes.slow) : name || '想一想'
    const detail =
      name && !life.upset ? name + ' ' + life.tally + (life.complete ? ' · 已完成' : '') : text
    if ($('wish').title !== detail) $('wish').title = detail
    if ($('wish').textContent !== text) $('wish').textContent = text
  }
  function update(now, dt, state, xr) {
    sparks(state.clock)
    refreshTimer()
    status()
    const display =
      Number(data.stored) > 0 &&
      (state.mode === 'feed' || state.mode === 'forage' || (state.onHand && !state.sleeping))
    if ($('pouch').hidden === !!display) $('pouch').hidden = !display
    if (display && $('pouch').textContent !== '◒  ' + data.stored + ' / 3')
      $('pouch').textContent = '◒  ' + data.stored + ' / 3'
    if (!world.visible || (!xr && document.hidden)) return
    const time = performance.now()
    const reading = room.host ? perception.sample(time, state, xr, full >= 91) : null
    if (reading) {
      const [, cm, deg] = reading.nearby.find(([id]) => id === reading.focus.id)
      const text =
        (Math.abs(deg) < 30 ? '前面' : Math.abs(deg) > 148 ? '身后' : deg > 0 ? '左边' : '右边') +
        ' · ' +
        perception.name(reading.focus.id) +
        ' ' +
        cm +
        ' 厘米'
      if ($('nearby').textContent !== text) $('nearby').textContent = text
    }
    let due
    if (reading) {
      latest = reading
      liveFrame = state
      motion.observe(reading, pet.root.rotation.y, xr)
      watching = xr
        ? (reading.target('person')?.distance ?? 999) < 110 ||
          (reading.target('hand')?.distance ?? 999) < 32
        : !document.hidden
      const upset = life.upset
      life.tick(dt, state, full)
      if (upset && !life.upset) {
        pause()
        if (!enabled) $('brain').dataset.status = ''
        say('我好多了，慢慢来吧')
        expedite(lanes.fast, time)
      }
      const before = mission.current?.phase
      mission.update(time, state, reading)
      const phase = mission.current?.phase
      if (phase && phase !== before) {
        if (phase === 'blocked') $('reflex').textContent = '东西挪走啦，再找找'
        if (phase === 'finish' && mission.current.instant) life.earn(mission.current.id)
        if (phase === 'blocked') expedite(lanes.fast, time)
      }
      // 进度可能在咀嚼或跑轮途中就达标。先等当前动作结束。
      const free =
        mission.ready &&
        !motion.busy &&
        state.mode === 'idle' &&
        !state.lookout &&
        !game.supplies.held &&
        !reading.interrupt &&
        time >= greetingUntil
      const missing = !life.complete && !life.upset && free ? neededSupply() : ''
      if (enabled && missing) {
        const label = '等你' + missing
        if ($('reflex').textContent !== label) $('reflex').textContent = label
      }
      if (enabled && !missing) due = nextDecision(lanes, time, life, free)
      if (
        motion.busy ||
        life.upset ||
        (enabled && (lanes.slow.controller || due || (life.wish && data.fast !== 'error')))
      ) {
        game.guide(
          0.5,
          free &&
            !life.upset &&
            !due &&
            !lanes.fast.controller &&
            !lanes.slow.controller &&
            (ctx.env.flowers.swooping || lanes.fast.next - time > 1800),
        )
      }
      showGoal()
    }
    const mind = room.host ? null : room.remoteMind
    renderProgress(room.host ? (enabled ? life : null) : mind?.enabled ? mind.life : null)
    // MR 预览复用两路 GPU 纹理，只有模型决策或网页预览才回读像素。
    const previewDue = xr
      ? !monitor.panel.visible || time - seen >= 150
      : !$('binoculars').hidden && time - seen >= 230
    if (due || previewDue) {
      eyes.capture(!xr || !!due)
      seen = time
    }
    if (xr) monitor.update()
    if (!room.host) return
    full = Math.max(0, full - dt * (state.mode === 'wheel' ? 1.15 : 0.28))
    if (prev !== state.mode) {
      if (state.auto && state.mode !== 'idle') record(state.mode)
      if (state.auto && state.mode === 'wash' && lastSnack) say('擦擦胡子，还有一点香味')
      if (prev === 'wheel' && state.mode === 'idle') say('跑热啦，想喝口水')
      prev = state.mode
    }
    if (due) {
      const images = eyes.snapshot()
      refreshTimer()
      if (enabled) think(due, lanes[due], state, images, reading)
    }
    const message = !life.upset && time < until ? line : state.caption
    state.companion = message
    if ($('caption').textContent !== message) $('caption').textContent = message
  }
  return {
    update,
    display: monitor,
    camera,
    replica: room.replica,
    pointer: perception.pointer,
    publish: room.publish,
    get guest() {
      return !room.host
    },
  }
}
