import { achievements, dreams, performances, quotas } from '../../shared/garden-life.js'

// 只在当前房间里记住经历。小朋友能通过停下来等待，让栗子的紧张感慢慢降下来。
export function gardenLife() {
  let wish = '',
    done = [],
    complete = false,
    upset = 0,
    tension = 0,
    quiet = 0,
    nextPerformance = null
  let exercise = 0,
    sleep = 0
  const eaten = new Set()
  const likes = {
    hungry: ['seed'],
    balance: ['water', 'veg', 'run'],
    vitality: ['run', 'rest'],
    discover: ['sniff', 'roam', 'dig', 'cache', 'watch'],
    delight: Object.keys(performances),
    solitude: ['quiet'],
  }
  function choose(id) {
    if (!Object.hasOwn(dreams, id) || !!upset !== (id === 'solitude')) return
    if (wish === id && !complete) return
    wish = id
    done = []
    eaten.clear()
    complete = false
    nextPerformance = null
    exercise = sleep = 0
  }
  function earn(id) {
    if (!wish || complete || !likes[wish].includes(id) || (id !== 'seed' && done.includes(id)))
      return
    done.push(id)
    if (done.length >= quotas[wish]) complete = true
  }
  function meal(kind, slot) {
    if (kind === 'feed' && wish === 'hungry') {
      if (slot >= 0 && eaten.has(slot)) return
      if (slot >= 0) eaten.add(slot)
      earn('seed')
    }
    if (kind === 'water') earn('water')
    if (kind === 'carrot' || kind === 'cabbage') earn('veg')
  }
  function disturb(amount) {
    if (upset === 2) return false
    quiet = 0
    tension = Math.min(10, tension + amount)
    const stage = tension >= 6 ? 2 : tension >= 3.5 ? 1 : 0
    if (stage <= upset) return false
    upset = stage
    return true
  }
  function tick(dt, state, full) {
    // 等手中正在进行的照护和落地完成后，再开始计算防御和冷静时间。
    if (!upset || state.pose.angry) quiet += dt
    if (!upset && quiet > 2) tension = Math.max(0, tension - dt * 0.78)
    if (upset && quiet > (upset === 2 ? 10 : 6)) {
      tension = 1
      upset = 0
      earn('quiet')
    }
    if (wish === 'hungry' && full >= 85) complete = true
    if (state.pose.wheel > 0.4) {
      exercise += dt
      if (exercise >= 2.5) earn('run')
    }
    if (state.sleeping) {
      sleep += dt
      if (sleep >= 1.5) earn('rest')
    }
    if (state.mode === 'dig' && state.pose.dig > 0.65) earn('dig')
    if (state.mode === 'roam' && state.pose.walk > 0.4) earn('roam')
    if (state.mode === 'sniff' && state.pose.sniff > 0.25) earn('sniff')
    if (state.mode === 'cache' && state.pose.bite > 0.75) earn('cache')
    if (nextPerformance && state.clock >= nextPerformance.until) {
      earn(nextPerformance.id)
      nextPerformance = null
    }
  }
  function save() {
    return {
      wish,
      done: [...done],
      complete,
      upset,
      tension,
      quiet,
      eaten: [...eaten],
      exercise,
      sleep,
    }
  }
  function restore(m) {
    if (
      !m ||
      !Object.hasOwn(dreams, m.wish) ||
      !Array.isArray(m.done) ||
      m.done.length > quotas[m.wish] ||
      !m.done.every((k) => achievements.includes(k) && likes[m.wish].includes(k)) ||
      ![0, 1, 2].includes(m.upset) ||
      ![m.tension, m.quiet, m.exercise, m.sleep].every((n) => Number.isFinite(n) && n >= 0) ||
      !Array.isArray(m.eaten) ||
      m.eaten.length > 3 ||
      !m.eaten.every(Number.isInteger)
    )
      return
    wish = m.wish
    nextPerformance = null
    done = m.done.slice()
    complete = !!m.complete
    upset = m.upset
    quiet = Math.min(m.quiet, 60)
    tension = Math.min(m.tension, 10)
    exercise = m.exercise
    sleep = m.sleep
    eaten.clear()
    for (const slot of m.eaten) eaten.add(slot)
  }
  return {
    tick,
    meal,
    disturb,
    choose,
    save,
    restore,
    earn,
    cancel() {
      nextPerformance = null
    },
    perform(id, clock) {
      nextPerformance = { id, until: clock + 1.65 }
    },
    get performing() {
      return !!nextPerformance
    },
    get wish() {
      return wish
    },
    get complete() {
      return complete
    },
    get done() {
      return done
    },
    get upset() {
      return upset
    },
    get tally() {
      return done.length + '/' + (quotas[wish] || 0)
    },
    used(slot) {
      return eaten.has(slot)
    },
    restock(slots) {
      for (const slot of slots) eaten.delete(slot)
    },
    packet(foods, audience, choosing) {
      return { wish, done: [...done], complete, upset, foods, audience, choosing }
    },
  }
}
