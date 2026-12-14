// 场景单位为 6.2 厘米。垫面宽、深分别扩大 √2，面积由原来的 2 倍变为 4 倍。
export const platform = {
  centerZ: 0.207,
  radiusX: 3.145 * 2,
  radiusZ: 3.145 * 2 * 0.866,
  topInset: 3.123 / 3.145,
}
export const front = platform.centerZ + platform.radiusZ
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
