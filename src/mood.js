// 精力和耐心只受实际互动和活动时间影响。重复抓起会烦躁，休息能恢复。
export function temperament() {
  let energy = 0.86,
    patience = 1,
    sinceGrab = 99,
    good = 0,
    angry = false
  function tick(dt, pose) {
    sinceGrab += dt
    good = Math.max(0, good - dt)
    const rest = pose.sleep || 0
    energy = Math.min(
      1,
      Math.max(
        0,
        energy +
          dt *
            (0.008 +
              rest * 0.12 -
              (pose.wheel || 0) * 0.077 -
              (pose.dig || 0) * 0.048 -
              (pose.jump || 0) * 0.13),
      ),
    )
    patience = Math.min(1, patience + dt * ((sinceGrab > 2 ? 0.051 : 0) + rest * 0.22))
    if (angry && pose.angry) patience = Math.min(1, patience + dt * 0.035)
    if (angry && patience > 0.66) angry = false
    pose.angry = angry && rest < 0.1 ? 1 : 0
    return rest > 0.6
      ? '安睡'
      : angry
        ? '生气'
        : energy < 0.27
          ? '困倦'
          : good > 0
            ? '开心'
            : pose.dig > 0.2 || pose.wheel > 0.1 || pose.jump > 0
              ? '兴奋'
              : '好奇'
  }
  function grab() {
    patience = Math.max(0, patience - (sinceGrab < 12 ? 0.49 : 0.11))
    sinceGrab = 0
    if (patience < 0.32) angry = true
  }
  function comfort(food = false) {
    patience = Math.min(1, patience + (food ? 0.78 : 0.52))
    if (food) energy = Math.min(1, energy + 0.16)
    good = 8
  }
  return {
    tick,
    grab,
    comfort,
    restore(percent) {
      if (Number.isFinite(percent)) energy = Math.max(0, Math.min(1, percent / 100))
    },
    get energy() {
      return Math.round(energy * 100)
    },
    get playful() {
      return !angry && energy > 0.32
    },
    wantsWheel() {
      return !angry && energy > 0.33 && (energy > 0.72 || Math.random() < energy * patience)
    },
    get angry() {
      return angry
    },
  }
}
