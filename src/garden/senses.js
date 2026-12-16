import { Vector3 } from 'three'

const names = {
  feed: '瓜子',
  water: '水',
  carrot: '胡萝卜',
  cabbage: '白菜',
  soil: '土盆',
  home: '小屋',
  wheel: '跑轮',
  flower: '小花',
  butterfly: '蝴蝶',
  hand: '手',
  person: '伙伴',
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const cm = 6.2
// 全部测量先转换到活动台的本地坐标。XR 变换和相机缩放都不会改变食物之间的距离。
export function senses({ pet, person, env, world, game }, notify) {
  const { pantry, home, ride, soil, flowers } = env
  const head = new Vector3(),
    base = new Vector3()
  const local = (o) => world.worldToLocal(o.getWorldPosition(new Vector3()))
  let targets = [],
    focus,
    viewer,
    hands = [],
    offered = null,
    cursor,
    old = {},
    lastTime = 0,
    reflexAt = 0,
    visitor = null,
    full = false
  const data = document.body.dataset
  game.offerPosition = (p) => (offered = world.worldToLocal(p.clone()))
  game.senseXR = (eye, points) => {
    const map = (p) => world.worldToLocal(new Vector3().copy(p))
    viewer = map(eye)
    hands = points.map(map)
  }
  function pointer(point) {
    cursor = point ? { point, time: performance.now() } : null
  }
  function measure(id, p, radius = 0, item = null) {
    const d = p.clone().sub(base)
    const face = id === 'person' || id === 'hand' || id === 'butterfly'
    if (face) d.subVectors(p, head)
    else d.y = 0
    const yaw = Math.atan2(d.x, d.z) - pet.root.rotation.y
    const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    const pitch = Math.atan2(head.y - p.y, Math.hypot(d.x, d.z))
    const distance = Math.max(0, (d.length() - radius) * cm)
    return { id, p, distance, angle, pitch, item, radius }
  }
  const sort = (a, b) => a.distance - b.distance
  function sample(time, state, xr, saturated) {
    full = saturated
    head.copy(local(pet.head))
    base.copy(local(pet.root))
    targets = [
      measure('home', home.position, 1.28),
      measure('wheel', ride.base.position, 1.34),
      measure('soil', soil.root.position, 1),
      measure('butterfly', flowers.insect.position),
      ...flowers.blooms.map((p) => measure('flower', p, 0.18)),
    ]
    for (const item of pantry)
      if (game.supplies.free(item) && item.root.visible)
        targets.push(measure(item.id, local(item.center), item.id === 'feed' ? 0.08 : 0.36, item))
    if (!game.supplies.held) offered = null
    if (offered) targets.push(measure(game.supplies.held.id, offered))
    targets.sort(sort)
    const social = []
    if (xr) {
      if (viewer) social.push(measure('person', viewer))
      for (const p of hands) social.push(measure('hand', p))
    } else {
      if (person.g.visible) {
        if (person.neck.visible) social.push(measure('person', local(person.neck), 1.36))
        if (state.reach > 0.01 || (person.arm.visible && state.mode === 'idle'))
          social.push(measure('hand', local(person.arm), 0.45))
      }
      if (cursor && time - cursor.time < 1600) social.push(measure('hand', cursor.point))
      if (state.onHand) social.push(measure('hand', base, 0.18))
    }
    if (offered) social.push(measure('hand', offered))
    const dt = (time - lastTime) / 1000
    lastTime = time
    const people = []
    for (const id of ['hand', 'person']) {
      const n = social.filter((t) => t.id === id).sort(sort)[0]
      const prev = old[id]
      if (!n) {
        delete old[id]
        continue
      }
      const range = id === 'hand' ? 16 : xr ? 52 : 23
      const speed = prev && dt > 0 && dt < 0.45 ? clamp((prev.d - n.distance) / dt, -100, 100) : 0
      n.speed = prev ? prev.speed * 0.57 + speed * 0.43 : 0
      const near = n.distance < range + (prev?.near ? 4 : 0)
      const abrupt = n.speed > 28
      const attempt = near && (!prev?.near || (abrupt && !prev?.abrupt))
      old[id] = { d: n.distance, near, abrupt, speed: n.speed }
      people.push(n)
      if (
        attempt &&
        time > reflexAt &&
        !state.sleeping &&
        !state.care &&
        !state.pose.bite &&
        (['idle', 'roam', 'sniff', 'hold'].includes(state.mode) ||
          (state.auto && ['forage', 'dig', 'wheel'].includes(state.mode)))
      ) {
        const action = abrupt
          ? 'shy'
          : id === 'person'
            ? 'listen'
            : n.distance < 6
              ? 'lean'
              : 'nose'
        reflexAt = time + 1350
        visitor = { id, signal: abrupt ? 'sudden' : 'visit', until: time + (abrupt ? 1400 : 2050) }
        notify(id === 'hand' ? 'handNear' : 'near')
        if (id === 'person') game.approach()
        game.express(action, n.angle, n.pitch)
        data.encounter = id + '-' + action
      }
    }
    focus =
      (offered && targets.find((t) => t.p === offered && t.distance < 13)) ||
      people.find((n) => old[n.id].near) ||
      targets[0]
    if (data.focus !== focus.id) data.focus = focus.id
    const distinct = [...new Map([...targets].reverse().map((t) => [t.id, t])).values()].sort(sort)
    const packet = (n) => [
      n.id,
      Math.min(255, Math.round(n.distance)),
      Math.round((n.angle * 180) / Math.PI),
      Math.round(n.speed || 0),
    ]
    const space = [10, 10, 10]
    for (const t of targets) {
      if (Math.abs(t.angle) > 2.35) continue
      const bucket = t.angle > 0.52 ? 0 : t.angle < -0.52 ? 2 : 1
      space[bucket] = Math.min(space[bucket], Math.round((t.distance / cm) * 10) / 10)
    }
    const guest = visitor?.until > time && people.find((n) => n.id === visitor.id && old[n.id].near)
    const gift = offered && focus.p === offered
    const target = (id) => people.find((n) => n.id === id) || targets.find((n) => n.id === id)
    return {
      signal: gift ? 'offer' : guest ? visitor.signal : 'none',
      interrupt: gift ? focus : guest || null,
      target,
      locate: (lock) => {
        if (!lock) return null
        if (lock.item)
          return targets.find((t) => t.item === lock.item && t.p.distanceTo(lock.p) <= 0.19)
        if (lock.id === 'flower') return targets.find((t) => t.p === lock.p)
        return target(lock.id)
      },
      space,
      nearby: [...people, ...distinct.slice(0, 6)].map(packet),
      focus,
      available: targets.filter(
        (t) => t.item && t.distance <= 34 && (t.id === 'water' || !full) && resolve('forage', t),
      ),
      food: targets.find(
        (t) => t.item && t.distance < 27 && (t.id === 'water' || !full) && resolve('forage', t),
      ),
    }
  }
  function resolve(mode, planned) {
    let n =
      planned &&
      targets.find((t) =>
        planned.item
          ? t.item === planned.item && t.p.distanceTo(planned.p) <= 0.19
          : planned.id === 'flower'
            ? t.p === planned.p
            : t.id === planned.id,
      )
    if (planned && !n) return null
    if (mode === 'forage') {
      n = n || targets.find((t) => t.item && t.distance < 27 && (t.id === 'water' || !full))
      if (!n?.item || (full && n.id !== 'water')) return null
    } else n = n || targets.find((t) => t.id !== 'butterfly')
    if (!n) return null
    const p = n.p.clone()
    const d = Math.hypot(p.x, p.z)
    const offset = 0.81 + n.radius + (n.item && n.item.root.parent !== world ? 0.35 : 0)
    const k = clamp((d - offset) / Math.max(d, 0.001), 0, 1)
    // 不穿过土盆、屋子或跑轮去拿后面的食物。
    if (n.item)
      for (const o of [soil.root, home, ride.base]) {
        const v = o.position
        const u = clamp((p.x * v.x + p.z * v.z) / (d * d || 1), 0, k)
        if (Math.hypot(p.x * u - v.x, p.z * u - v.z) < (o === soil.root ? 1.18 : 1.38)) return null
      }
    return {
      x: p.x * k,
      z: p.z * k,
      item: n.item,
      consume: !!planned?.consume,
      moved: () => local(n.item.center).distanceTo(p) > 0.19,
    }
  }
  game.targets(resolve)
  return { sample, pointer, resolve, name: (id) => names[id] }
}
