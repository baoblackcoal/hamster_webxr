import { foods } from './food'

// 同一品种的场景、网页和 MR 入口共用一份库存，食盆本身保留在垫子上。
export function stock(pantry) {
  const entries = Object.keys(foods).map((id) => ({
    id,
    items: pantry.filter((p) => p.id === id).map((p) => p.contents),
    buttons: [...document.querySelectorAll('[data-kind="' + id + '"],#' + id)],
  }))
  const until = {},
    labels = {}
  let held = '',
    eating = ''
  function available(id) {
    return held !== id && eating !== id && !until[id]
  }
  function release() {
    held = ''
  }
  function finish() {
    if (eating) until[eating] = performance.now() + 5000
    eating = ''
  }
  function start(id) {
    finish()
    if (held === id) release()
    eating = id
  }
  function update() {
    const now = performance.now()
    for (const { id, items, buttons } of entries) {
      if (until[id] <= now) delete until[id]
      const busy = !available(id)
      const text = until[id]
        ? Math.ceil((until[id] - now) / 1000) + '秒'
        : held === id
          ? '手中'
          : eating === id
            ? '进食中'
            : ''
      if (labels[id] === text) continue
      labels[id] = text
      for (const obj of items) obj.visible = !busy
      for (const button of buttons) {
        button.disabled = busy
        button.lastChild.textContent = text || (button.id === 'feed' ? '喂食' : foods[id])
        button.title = foods[id] + (busy ? ' · ' + text : '')
      }
    }
  }
  return {
    available,
    release,
    start,
    finish,
    labels,
    update,
    take(id) {
      held = id
    },
    get held() {
      return held
    },
  }
}
