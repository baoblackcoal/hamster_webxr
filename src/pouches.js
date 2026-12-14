// 使用头部局部坐标。栗子面向观察者时，负值在画面左边，正值在右边。
export function feedingSide(pet, point) {
  const x = pet.head.worldToLocal(point.clone()).x
  return Math.abs(x) < 0.1 ? 0 : Math.sign(x)
}

// 三颗达到 D 档。起始侧分两次填满，另一侧留给一颗。
// 按放入顺序记录每一颗，回窝时可以确切地从原来那一侧取出。
export function pouchLoads(seeds) {
  const loads = [0, 0]
  seeds.forEach((side, index) => {
    loads[side < 0 ? 0 : 1] = index === 0 ? 2 / 3 : 1
  })
  return loads
}

export function chooseSide(seeds, requested) {
  const [left, right] = pouchLoads(seeds)
  const side = requested || (left <= right ? -1 : 1)
  return (side < 0 ? left : right) < 1 ? side : 0
}
