import { allowedActions, allowedGoals } from '../../shared/garden-policy.js'

const places = { wheel: 'wheel', dig: 'soil', cache: 'home', sleep: 'home' }
const social = ['hand', 'person', 'butterfly']
const final = (phase) => phase === 'finish' || phase === 'blocked'

// 每个目标只绑定一次实物。模型只拿到类别、距离和方位，引用和坐标留在本机。
export function intentions(game, senses) {
  let current = null,
    reading,
    state,
    now,
    epoch = 0
  function clear() {
    current = null
    epoch++
    game.plan('')
  }
  function targetFor(id, observation) {
    if (places[id]) return observation.target(places[id])
    if (id === 'forage') return observation.food
    if (id === 'watch' && observation.butterfly) return observation.butterfly
    if (id === 'watch' || id === 'greet') {
      if (['hand', 'person'].includes(observation.focus.id)) return observation.focus
      return observation.target('person') || observation.target('hand') || observation.focus
    }
    if (id === 'sniff') return observation.focus
    return null
  }
  function block() {
    current.phase = 'blocked'
    game.abandon(current.id)
    game.express('listen')
    epoch++
  }
  function update(time, frame, observation) {
    now = time
    state = frame
    reading = observation
    if (!current || final(current.phase)) return
    const { id, target, instant, since } = current
    if (instant) {
      current.phase = now - since > (state.onHand ? 3000 : 4700) ? 'finish' : 'engage'
      if (id === 'watch' && target?.id === 'butterfly' && !reading.interrupt) {
        const live = reading.locate(target)
        if (live) game.interest(Math.sin(live.angle), live.pitch)
      }
    } else {
      current.phase = game.goalPhase
      if (state.mode !== 'idle' && state.mode !== id && current.phase !== 'prepare') return block()
    }
    if (current.phase === 'finish') return
    // 自己已经取到的那颗食物会从垫子上消失，不能误判成被拿走。
    const eating = id === 'forage' && current.phase === 'engage'
    if (!eating && target && !reading.locate(target)) return block()
    if (id === 'dig' && !game.canDig && current.phase !== 'engage') return block()
    if (id === 'forage' && !eating && !senses.resolve(id, target)) return block()
  }
  function assign(id, request, context) {
    if (!allowedGoals({ ...context, life: undefined }).includes(id)) return false
    const target = targetFor(id, request)
    const live = reading.locate(target)
    if ((target && !live) || (id === 'forage' && (!live || !senses.resolve(id, live)))) return false
    if (id === 'sniff' && !social.includes(target.id) && !state.onHand && !senses.resolve(id, live))
      return false
    const instant =
      state.onHand ||
      id === 'watch' ||
      id === 'greet' ||
      (id === 'sniff' && social.includes(target.id))
    current = { id, target, since: now, instant, phase: instant ? 'engage' : 'prepare' }
    epoch++
    game.plan('')
    if (state.onHand || !instant) game.plan(id, request.consume ? { ...live, consume: true } : live)
    else {
      if (id === 'greet') game.approach()
      game.interest(Math.sin(live.angle), live.pitch)
      game.express(id === 'sniff' ? 'nose' : 'listen', live.angle, live.pitch)
    }
    return true
  }
  function step() {
    const phase = current?.phase || 'observe'
    const lock = current?.target
    const aim =
      reading.interrupt ||
      (phase === 'blocked'
        ? reading.focus
        : phase === 'finish'
          ? null
          : current?.id === 'roam'
            ? reading.focus
            : reading.locate(lock))
    return {
      aim,
      fields: {
        phase,
        signal: reading.signal,
        target: lock?.id || '',
        aim: aim?.id || '',
        range: Math.min(255, Math.round(aim?.distance || 0)),
        bearing: Math.round(((aim?.angle || 0) * 180) / Math.PI),
        canCache: game.canCache,
      },
    }
  }
  function apply(id, token, original) {
    const { aim, fields } = step()
    if (
      state.sleeping ||
      state.pose.bite ||
      state.care ||
      epoch !== token ||
      !current ||
      fields.signal !== original.signal ||
      fields.aim !== original.aim ||
      !allowedActions(original).includes(id) ||
      !allowedActions({
        ...original,
        ...fields,
        mode: state.mode,
        mood: state.mood,
        needs: [state.energy],
      }).includes(id)
    )
      return false
    const angle = aim?.angle || 0,
      pitch = aim?.pitch || 0
    if (id === 'turn' && game.mode === 'idle') game.interest(Math.sin(angle), pitch)
    game.express(id, angle, pitch)
    return true
  }
  return {
    update,
    assign,
    step,
    apply,
    clear,
    get current() {
      return current
    },
    get epoch() {
      return epoch
    },
    get ready() {
      return !current || final(current.phase)
    },
  }
}
