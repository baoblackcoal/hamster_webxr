export const durations = [1, 3, 9, 18, 30]

export function timeLabel(ms) {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)
}

// 只累计负责决策的设备在前台运行双模型的时间。喂食和一次模型请求都不重置计时。
export function modelSession() {
  let minutes = 3,
    elapsed = 0,
    since = null
  const remaining = () => Math.max(0, minutes * 60000 - elapsed)
  return {
    get minutes() {
      return minutes
    },
    get left() {
      return remaining()
    },
    advance(now, active) {
      if (since !== null) elapsed += Math.max(0, now - since)
      since = active && remaining() ? now : null
      return remaining()
    },
    select(value) {
      if (!durations.includes(value)) return
      if (!remaining()) elapsed = 0
      minutes = value
    },
    restart() {
      elapsed = 0
      since = null
    },
    save() {
      return { minutes, left: Math.ceil(remaining()) }
    },
    restore(value) {
      if (
        !durations.includes(value?.minutes) ||
        !Number.isInteger(value.left) ||
        value.left < 0 ||
        value.left > value.minutes * 60000
      )
        return
      minutes = value.minutes
      elapsed = minutes * 60000 - value.left
      since = null
    },
  }
}
