import { quotas } from '../../shared/garden-life.js'

// 任务只读取已确认的事件。颊囊库存、模型意图、靠近食物都不属于进食记录。
export function taskProgress(state) {
  if (!state || state.upset || !Object.hasOwn(quotas, state.wish) || !Array.isArray(state.done))
    return null
  const { wish, done, complete } = state
  const total = quotas[wish]
  const count = Math.min(done.length, total)
  const left = total - count
  let goal, result
  if (wish === 'hungry') {
    goal = '找到并吃掉 ' + total + ' 颗瓜子'
    result =
      '已吃 ' +
      count +
      ' 颗，' +
      (left === 0 ? '完成啦！' : complete ? '已经饱啦' : '还差 ' + left + ' 颗')
  } else if (wish === 'delight') {
    goal = '做 ' + total + ' 种可爱动作'
    result = '已做 ' + count + ' 种，' + (left ? '还差 ' + left + ' 种' : '完成啦！')
  } else if (wish === 'discover') {
    goal = '探索 ' + total + ' 种花园活动'
    result = '已玩 ' + count + ' 种，' + (left ? '还差 ' + left + ' 种' : '完成啦！')
  } else if (wish === 'vitality' || wish === 'balance') {
    const tasks =
      wish === 'balance'
        ? { water: '喝水', veg: '吃菜', run: '跑轮' }
        : { run: '跑轮', rest: '睡觉' }
    goal = Object.values(tasks).join('、')
    const pending = Object.keys(tasks)
      .filter((k) => !done.includes(k))
      .map((k) => tasks[k])
    result = !count
      ? '还有 ' + total + ' 件事'
      : left
        ? '还要' + pending.join('、')
        : '全部完成啦！'
  } else {
    goal = '安静休息一会儿'
    result = complete ? '心情好起来啦' : '给我一点时间吧'
  }
  return { goal, result, count, total, complete }
}

export function progressPanel(panel) {
  const goal = panel.querySelector('#task-goal')
  const result = panel.querySelector('#task-result')
  const meter = panel.querySelector('#task-meter')
  let previous
  return function render(state) {
    const detail = taskProgress(state)
    if (!detail) {
      if (!panel.hidden) {
        panel.hidden = true
        goal.textContent = result.textContent = ''
        previous = null
      }
      return
    }
    if (detail.goal === previous?.goal && detail.result === previous.result) return
    previous = detail
    panel.hidden = false
    panel.dataset.complete = String(detail.complete)
    goal.textContent = detail.goal
    result.textContent = detail.result
    meter.replaceChildren(
      ...Array.from({ length: detail.total }, (_, i) => {
        const step = document.createElement('i')
        if (i < detail.count) step.className = 'filled'
        return step
      }),
    )
  }
}
