import { onPlatform } from '../platform.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// 每次停稳后，以实际落脚点为起点。移动食物只需重算最后一段。
export function gardenPaths({ soil, home, ride, bowl }, origin = { x: 0, z: 0 }) {
  const obstacles = [
    [soil.root.position, 1.55],
    [home.position, 1.94],
    [ride.base.position, 1.88],
    [bowl.position, 1.02],
  ]
  function clear(a, b) {
    const x = b.x - a.x,
      z = b.z - a.z
    return obstacles.every(([p, r]) => {
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)))
      return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t) >= r
    })
  }
  const center = { x: origin.x, z: origin.z, cost: 0 }
  const nodes = [center]
  for (const [p, r] of obstacles) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const x = p.x + Math.sin(a) * (r + 0.14),
        z = p.z + Math.cos(a) * (r + 0.14)
      if (onPlatform(x, z, 0.78)) nodes.push({ x, z, cost: Infinity })
    }
  }
  const pending = new Set(nodes)
  while (pending.size) {
    let best
    for (const p of pending) if (!best || p.cost < best.cost) best = p
    if (!Number.isFinite(best.cost)) break
    pending.delete(best)
    for (const p of pending) {
      const cost = best.cost + distance(best, p)
      if (cost < p.cost && clear(best, p)) {
        p.cost = cost
        p.prev = best
      }
    }
  }
  function path(target, offset = 0) {
    let end
    for (const p of nodes) {
      const d = distance(p, target)
      const step = Math.max(0, d - offset)
      const cost = p.cost + step
      if (!Number.isFinite(cost) || cost >= (end?.cost ?? Infinity)) continue
      const k = step / (d || 1)
      const candidate = {
        x: p.x + (target.x - p.x) * k,
        z: p.z + (target.z - p.z) * k,
        cost,
        prev: p,
      }
      if (!onPlatform(candidate.x, candidate.z, 0.74) || !clear(p, candidate)) continue
      end = candidate
      if (p === center) break
    }
    if (!end) return null
    return {
      x: end.x,
      z: end.z,
      lengthXZ: end.cost,
      at(progress) {
        const s = end.cost * progress
        let b = end
        while (b.prev.prev && b.prev.cost > s) b = b.prev
        const a = b.prev,
          t = (s - a.cost) / (b.cost - a.cost || 1)
        const face = b === end ? target : b
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          heading: Math.atan2(face.x - a.x, face.z - a.z),
        }
      },
    }
  }
  path.safe = (p) => onPlatform(p.x, p.z, 0.74) && clear(p, p)
  path.landing = (p) => {
    if (path.safe(p)) return p
    for (let r = 0.15; r < 4; r += 0.15) {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const q = { x: p.x + r * Math.cos(a), z: p.z + r * Math.sin(a) }
        if (path.safe(q)) return q
      }
    }
    return center
  }
  return path
}
