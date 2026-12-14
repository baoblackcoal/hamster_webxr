// 距离阈值分开，合拢时触发，张开后才允许下一次。
// 同一次手势可能同时产生关节变化、gamepad 按下和 WebXR select。
export class Pinch {
  down = false
  byDistance = false
  last = -Infinity
  released = -Infinity
  sample(gap, button, now) {
    // 指尖短暂丢失并不代表已松开。手柄模式仍可仅凭按键完成一次操作。
    if (this.down && this.byDistance && !Number.isFinite(gap)) return false
    const pressed = gap <= 0.021 || button >= 0.8
    const open = gap >= 0.034 && button <= 0.45
    if (this.down && open) {
      this.down = false
      this.released = now
    }
    if (!pressed || this.down) return false
    this.down = true
    this.byDistance = gap <= 0.021
    if (now - this.last < 210 || now - this.released < 75) return false
    this.last = now
    return true
  }
  native(now) {
    if (this.down || now - this.released < 200 || now - this.last < 240) return false
    this.last = now
    return true
  }
}
