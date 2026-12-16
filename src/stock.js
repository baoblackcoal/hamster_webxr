import { onPlatform } from './platform'
import { foods } from './food'
import { v } from './shapes'

// 按实物保留位置与计时。菜单只在该品种一件都不剩时禁用。
export function stock({ pantry, world, home, ride, soil, bowl }) {
  const entries = Object.keys(foods).map((id) => ({
    id,
    items: pantry.filter((p) => p.id === id),
    buttons: [...document.querySelectorAll('[data-kind="' + id + '"],#' + id)],
  }))
  const labels = {},
    point = v()
  let held = null,
    eating = null,
    pending = null
  function free(p) {
    return p !== held && p !== eating && p !== pending && !p.until
  }
  function find(id) {
    return pantry.find((p) => p.id === id && free(p))
  }
  function release() {
    held = null
  }
  function finish() {
    if (eating) eating.until = performance.now() + 5000
    eating = null
  }
  function reserve(id, item) {
    pending = item || find(id)
    if (held === pending) release()
  }
  function start(id) {
    finish()
    eating = pending?.id === id ? pending : find(id)
    pending = null
    return eating
  }
  function place(pos) {
    if (!held) return false
    const { x, y, z } = pos
    const p = held
    release()
    const src = world.worldToLocal(p.root.getWorldPosition(point))
    const margin = p.id === 'feed' ? 0.12 : 0.42
    if (
      y < -0.75 ||
      y > 3.2 ||
      !onPlatform(x, z, margin) ||
      Math.hypot(src.x - x, src.z - z) < 0.29
    )
      return false
    for (const [o, r] of [
      [home, 1.22],
      [ride.base, 1.16],
      [soil.root, 1.04],
    ]) {
      if (Math.hypot(o.position.x - x, o.position.z - z) < r + margin) return false
    }
    const bowlDistance = Math.hypot(x - bowl.position.x, z - bowl.position.z)
    if (bowlDistance < 0.5 + margin) {
      if (p.id !== 'feed' || bowlDistance > 0.5) return false
      const contents = bowl.getObjectByName('bowl-contents')
      contents.add(p.root)
      const r = Math.random() * 0.35,
        a = Math.random() * 2 * Math.PI
      p.root.position.set(r * Math.cos(a), 0.58 - r * 0.28, r * Math.sin(a))
      return true
    }
    world.add(p.root)
    p.root.position.set(x, p.id === 'feed' ? 0.09 : 0, z)
    if (p.id === 'feed') p.root.rotation.x = Math.PI / 2
    p.root.visible = true
    return true
  }
  function update() {
    const now = performance.now()
    for (const { id, items, buttons } of entries) {
      let count = 0,
        next = Infinity
      for (const p of items) {
        if (p.until <= now) p.until = 0
        p.root.visible = free(p)
        if (p.root.visible) count++
        if (p.until) next = Math.min(next, p.until)
      }
      if (id === 'feed' && document.body.dataset.seeds !== String(count))
        document.body.dataset.seeds = count
      const text = count
        ? ''
        : next !== Infinity
          ? Math.ceil((next - now) / 1000) + '秒'
          : held?.id === id
            ? '手中'
            : '进食中'
      if (labels[id] === text) continue
      labels[id] = text
      for (const b of buttons) {
        b.disabled = !count
        b.lastChild.textContent = text || (b.id === 'feed' ? '喂食' : foods[id])
        b.title = foods[id] + (text ? ' · ' + text : '')
      }
    }
  }
  return {
    // 共享房间里使用控制端给出的库存状态与倒计时。
    reflect(remote) {
      for (const { id, buttons } of entries) {
        const text = typeof remote[id] === 'string' ? remote[id].slice(0, 4) : ''
        if (labels[id] === text) continue
        labels[id] = text
        for (const b of buttons) {
          b.disabled = !!text
          b.lastChild.textContent = text || (b.id === 'feed' ? '喂食' : foods[id])
        }
      }
    },
    resume() {
      held = pending = eating = null
      for (const item of pantry) item.until = item.root.visible ? 0 : performance.now() + 5000
      for (const id of Object.keys(labels)) delete labels[id]
      update()
    },
    labels,
    update,
    finish,
    free,
    start,
    reserve,
    release,
    place,
    available: (id) => !!find(id),
    take(item) {
      held = item
    },
    get held() {
      return held
    },
    cancel() {
      pending = null
    },
  }
}
