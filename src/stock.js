import { onPlatform } from './platform'
import { foods, refills } from './food'
import { v } from './shapes'

const saveKey = 'lizi.pantry.v1'
const canStore = (value) =>
  Array.isArray(value) && value.length <= 3 && value.every((s) => s === -1 || s === 1)
// 一个物件对应一份库存。手持、排队、进食只暂时隐藏，入嘴才正式扣除。
export function stock({ pantry, world, home, ride, soil, bowl }, seeds) {
  const entries = Object.keys(foods).map((id) => ({
    id,
    items: pantry.filter((p) => p.id === id),
    button: document.querySelector('[data-kind="' + id + '"]'),
    buy: document.querySelector('[data-refill="' + id + '"]'),
  }))
  const labels = {},
    point = v()
  const water = pantry.find((p) => p.id === 'water')
  const liquid = water.root.getObjectByName('liquid')
  const main = document.getElementById('feed')
  const note = document.getElementById('stock-note')
  let held = null,
    eating = null,
    pending = null
  try {
    const data = JSON.parse(localStorage.getItem(saveKey))
    if (data?.spent?.length === pantry.length && canStore(data.seeds)) {
      pantry.forEach((p, i) => (p.spent = data.spent[i] === true))
      seeds.splice(0, seeds.length, ...data.seeds)
    }
  } catch {}
  function save() {
    try {
      localStorage.setItem(saveKey, JSON.stringify({ spent: pantry.map((p) => p.spent), seeds }))
    } catch {
      note.textContent = '仅在本次游戏中保存'
    }
  }
  function free(p) {
    return p !== held && p !== eating && p !== pending && !p.spent
  }
  function find(id) {
    return pantry.find((p) => p.id === id && free(p))
  }
  function release() {
    held = null
  }
  function finish() {
    eating = null
  }
  function consume() {
    if (!eating || eating.spent) return
    eating.spent = true
    save()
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
  function refill(id) {
    const slots = []
    for (const [i, p] of pantry.entries()) {
      if (p.id !== id || !p.spent || p === eating) continue
      p.spent = false
      slots.push(i)
      if (slots.length === (id === 'feed' ? 5 : 1)) break
    }
    if (slots.length) {
      save()
      update()
      note.textContent =
        id === 'water' ? '已倒满一杯水' : foods[id] + ' +' + slots.length + ' · 已补好'
    }
    return slots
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

  function display(entry, text, missing) {
    const { id, button, buy } = entry
    if (labels[id] === text && entry.missing === missing) return
    entry.missing = missing
    const previous = Number(labels[id]) || 0
    labels[id] = text
    const count = Number(text) || 0
    const empty = text === '已用完'
    const amount = id === 'feed' ? Math.min(5, missing) : 1
    const unit = id === 'feed' ? '颗' : id === 'water' ? '杯' : '份'
    button.disabled = !count
    button.lastChild.textContent = foods[id] + ' ' + (count || empty ? count : text)
    button.title = count ? '喂' + foods[id] + ' · 还有' + count + unit : foods[id] + text
    buy.disabled = !missing
    buy.textContent = buy.disabled
      ? count
        ? '已备满'
        : text
      : id === 'feed'
        ? '买 ' + amount + ' 颗'
        : refills[id]
    buy.setAttribute(
      'aria-label',
      refills[id] + (buy.disabled ? ' · ' + buy.textContent : ' ' + amount + unit),
    )
    if (id === 'feed') {
      document.body.dataset.seeds = String(count)
      main.dataset.empty = String(empty)
      main.disabled = !count && !empty
      main.lastChild.textContent = empty ? '补给' : count ? '喂食' : text
      main.title = empty ? '瓜子用完了，打开喂食篮' : button.title
    }
    if (empty || (count < previous && count > 0))
      note.textContent = empty ? foods[id] + '用完啦 · 免费补给' : '游戏内补给 · 免费'
  }
  function update() {
    for (const entry of entries) {
      const { id, items } = entry
      let count = 0,
        missing = 0
      for (const p of items) {
        const ready = free(p)
        if (ready) count++
        if (p.spent && p !== eating) missing++
        p.root.visible = ready || (p === water && p.spent && p !== eating)
      }
      const busy =
        held?.id === id ? '手中' : pending?.id === id || eating?.id === id ? '进食中' : '已用完'
      display(entry, count ? String(count) : busy, missing)
    }
    liquid.visible = !water.spent
  }
  return {
    reflect(remote, treats) {
      for (const entry of entries) {
        const text = String(remote[entry.id] || '已用完').slice(0, 4)
        const missing = entry.items.filter((p) => treats[pantry.indexOf(p)]?.[5] === 1).length
        display(entry, text, text === '进食中' || text === '手中' ? 0 : missing)
      }
      liquid.visible = remote.water !== '已用完'
    },
    resume(treats) {
      held = pending = eating = null
      if (treats) pantry.forEach((p, i) => (p.spent = treats[i]?.[5] === 1))
      for (const id of Object.keys(labels)) delete labels[id]
      update()
      save()
    },
    save,
    consume,
    refill,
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
      if (free(item)) held = item
    },
    get held() {
      return held
    },
    cancel() {
      pending = null
    },
  }
}
