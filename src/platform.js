// 场景单位为 6.2 厘米。长短轴各扩大 √2，面积翻倍，家具和栗子保持原尺寸。
const radius = 3.145 * 2 * Math.SQRT2
export const platform = {
  centerZ: 0.207,
  radiusX: radius,
  radiusZ: radius * 0.866,
  topInset: 3.123 / 3.145,
}
export const front = platform.centerZ + platform.radiusZ
export const metresPerUnit = 0.062
// 桌面、头显与联机共用摆位。正前方留出上下手掌的路线。
export const gardenLayout = {
  home: [4.35, 0, -2.6],
  wheel: [0.45, 0, -4.42],
  soil: [-4.12, 0, 1.26],
  bowl: [4.54, 0, 1.14],
  water: [-2.36, 0, 3.42],
  carrot: [3.94, 0, 2.97],
  cabbage: [2.46, 0, 3.67],
  seeds: [
    [1.35, 1.45],
    [-1.65, 1.73],
    [-2.45, -2.87],
    [2.22, 5.95],
    [-3.07, 5.5],
    [-6.48, -2.32],
  ],
}
export function overviewSpan(aspect) {
  return Math.max(1.69 * radius, (2.36 * radius) / aspect)
}

// 在外圈选一小段能直行的路，到起点的路线由当前位置单独规划。
export function stroll({ home, ride, soil, bowl }) {
  const obstacles = [
    [home, 1.94],
    [ride.base, 1.88],
    [soil.root, 1.55],
    [bowl, 1.21],
  ]
  function clear(from, to) {
    const x = to.x - from.x,
      z = to.z - from.z
    return obstacles.every(([o, r]) => {
      const p = o.position
      const a = p.x - from.x,
        b = p.z - from.z
      const u = Math.max(0, Math.min(1, (x * a + z * b) / (x * x + z * z)))
      return Math.hypot(a - u * x, b - u * z) >= r
    })
  }
  const point = (a) => ({
    x: (platform.radiusX - 1.32) * Math.sin(a),
    z: platform.centerZ + (platform.radiusZ - 1.32) * Math.cos(a),
  })
  const start = Math.random() * Math.PI * 2
  for (let i = 0; i < 32; i++) {
    const a = start + (i * Math.PI) / 16
    const from = point(a),
      to = point(a + 0.24)
    if (clear(from, to)) return { from, to }
  }
  return { from: point(0), to: point(0.24) }
}
// 栗子自然站立时从脚底到头顶（不计呆毛）约为两个场景单位。
const standingHeight = 2
export const menuHeight = 10 * standingHeight
export const statusHeight = 5 * standingHeight
export function onPlatform(x, z, inset = 0) {
  return (
    (x / (platform.radiusX - inset)) ** 2 +
      ((z - platform.centerZ) / (platform.radiusZ - inset)) ** 2 <=
    1
  )
}
