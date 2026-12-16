import { Vector3 } from 'three'

// 路障扩大到能容纳仓鼠身体的半径，图中的节点仅用于必要的绕行。
export function navigation(corners, obstacles) {
  const rim = []
  const { x, z } = corners[1]
  for (let i = 0; i < 4; i++) {
    const a = corners[i],
      b = corners[(i + 1) % 4]
    const count = Math.ceil(a.distanceTo(b) / 0.85)
    for (let j = 0; j < count; j++) rim.push(a.clone().lerp(b, j / count))
  }
  const clear = (a, b) => {
    const dx = b.x - a.x,
      dz = b.z - a.z
    return obstacles.every(([cx, cz, r]) => {
      const t = Math.min(
        1,
        Math.max(0, ((cx - a.x) * dx + (cz - a.z) * dz) / (dx * dx + dz * dz || 1)),
      )
      return Math.hypot(cx - a.x - t * dx, cz - a.z - t * dz) > r + 1.035
    })
  }
  const neighbors = rim.map((a) => rim.map((b) => (clear(a, b) ? a.distanceTo(b) : Infinity)))
  // 在瓜子周围选择一个能伸爪的位置。只用视觉识别出的中心点来规划。
  function route(start, target, collect = false) {
    const ends = []
    if (!collect) ends.push(target)
    else {
      const angle = Math.atan2(start.x - target.x, start.z - target.z)
      for (let i = 0; i < 32; i++) {
        const t = angle + (i * Math.PI) / 16
        const p = target.clone().add(new Vector3(0.89 * Math.sin(t), 0, 0.89 * Math.cos(t)))
        if (Math.abs(p.x) < x + 0.32 && Math.abs(p.z) < z + 0.25 && clear(p, p)) ends.push(p)
      }
    }
    if (!ends.length) return null
    const costs = rim.map((p) => (clear(start, p) ? start.distanceTo(p) : Infinity))
    const previous = rim.map(() => -1),
      visited = new Set()
    let best = Infinity,
      at = -1,
      last
    function connect(pos, cost, index) {
      for (const end of ends) {
        const d = cost + pos.distanceTo(end)
        if (d < best && clear(pos, end)) {
          best = d
          last = end
          at = index
        }
      }
    }
    connect(start, 0, -1)
    while (true) {
      let next = -1,
        low = best
      for (let i = 0; i < rim.length; i++) {
        if (!visited.has(i) && costs[i] < low) {
          next = i
          low = costs[i]
        }
      }
      if (next < 0) break
      visited.add(next)
      connect(rim[next], low, next)
      for (let i = 0; i < rim.length; i++) {
        const d = low + neighbors[next][i]
        if (d < costs[i]) {
          costs[i] = d
          previous[i] = next
        }
      }
    }
    if (!last) return null
    const path = [last]
    while (at >= 0) {
      path.unshift(rim[at])
      at = previous[at]
    }
    return path
  }
  // 所有位置都留出路障的安装空间，随时开关路障不会把瓜子埋在下面。
  function sample(pos, used) {
    const valid = (p) =>
      p.distanceTo(pos) > 2.15 &&
      used.every((q) => p.distanceTo(q) > 2.35) &&
      obstacles.every(([cx, cz, r]) => Math.hypot(cx - p.x, cz - p.z) > r + 0.64) &&
      route(pos, p, true)
    for (let i = 0; i < 100; i++) {
      const p = new Vector3(
        (Math.random() * 2 - 1) * (x + 0.53),
        0,
        (Math.random() * 2 - 1) * (z + 0.56),
      )
      if (valid(p)) return p
    }
    return rim.find(valid).clone()
  }
  return { route, sample }
}
