import { nextSteps, wishesFor } from './garden-life.js'
// 浏览器执行和云端选项使用同一份规则。目标决定可用的动作，短暂来访只改变眼前一步。
export const phases = {
  observe: '正在观察',
  prepare: '定位目标',
  approach: '正在靠近',
  engage: '正在互动',
  finish: '已经完成',
  blocked: '目标失效',
}
export const signals = {
  none: '平稳',
  sudden: '突然靠近，稍停避让',
  visit: '有人靠近，短暂回应后继续',
  offer: '手递来食物，先确认气味',
}
export function allowedGoals(c) {
  if (c.life) return wishesFor(c)
  const goals = ['watch', 'greet', 'sniff', 'stretch', 'wash']
  if (c.mode === 'hold') return goals
  goals.push('sleep', 'roam')
  if (c.food) goals.push('forage')
  if (c.soil) goals.push('dig')
  if (c.stored && c.canCache !== false) goals.push('cache')
  if (c.needs[0] > 32 && c.mood !== '生气') goals.push('wheel')
  return goals
}

const steps = {
  // 从左到右为定位、接近、到达。动作名对应真实可播放的姿态和步速。
  forage: [
    ['turn', 'nose'],
    ['turn', 'nose', 'hurry'],
    ['nose', 'blink'],
  ],
  sniff: [
    ['turn', 'nose'],
    ['turn', 'nose', 'pause'],
    ['nose', 'turn', 'listen'],
  ],
  wheel: [
    ['turn', 'bounce'],
    ['turn', 'hurry'],
    ['hurry', 'listen', 'blink'],
  ],
  dig: [
    ['turn', 'nose'],
    ['nose', 'hurry'],
    ['nose', 'pause'],
  ],
  cache: [
    ['turn', 'listen'],
    ['turn', 'hurry'],
    ['nose', 'listen'],
  ],
  sleep: [
    ['turn', 'blink'],
    ['blink', 'listen'],
    ['blink', 'listen'],
  ],
  roam: [
    ['turn', 'listen'],
    ['turn', 'pause', 'hurry'],
    ['turn', 'nose', 'listen'],
  ],
  wash: [
    ['blink', 'nose'],
    ['blink', 'nose'],
    ['blink', 'nose'],
  ],
  stretch: [
    ['blink', 'listen'],
    ['blink', 'listen'],
    ['blink', 'bounce'],
  ],
  watch: [
    ['turn', 'listen', 'blink'],
    ['turn', 'listen'],
    ['turn', 'listen', 'blink'],
  ],
  greet: [
    ['turn', 'listen'],
    ['turn', 'listen'],
    ['turn', 'listen', 'bounce'],
  ],
}
export function allowedActions(c) {
  if (c.life?.choosing) return nextSteps(c)
  const touch = c.aim === 'hand' && (c.mode === 'hold' || c.range <= 6) && c.mood !== '生气'
  let list
  if (c.signal === 'sudden') list = ['shy', 'listen']
  else if (c.signal === 'offer') list = ['turn', 'nose']
  else if (c.signal === 'visit')
    list = touch ? ['lean', 'nose', 'blink'] : ['turn', 'listen', 'nose']
  else if (c.phase === 'blocked') list = ['listen', 'turn']
  else if (c.phase === 'finish')
    list = ['forage', 'cache', 'dig'].includes(c.plan)
      ? ['wipe', 'blink', 'nose']
      : c.plan === 'wheel' || c.plan === 'roam'
        ? ['relax', 'blink', 'listen']
        : ['blink', 'listen']
  else {
    list = steps[c.plan][c.phase === 'engage' ? 2 : c.phase === 'approach' ? 1 : 0]
    if (touch && ['watch', 'greet', 'sniff'].includes(c.plan)) list = [...list, 'lean']
    if (c.needs[0] <= 32 || c.mood === '生气')
      list = list.filter((id) => !['hurry', 'bounce'].includes(id))
  }
  // 至少保留两个选项，避免同一个目标每一拍都只剩唯一动作。
  if (list.length === 1) return [...list, list[0] === 'listen' ? 'blink' : 'listen']
  return list.length > 2 ? list.filter((id) => id !== c.reaction) : list
}
