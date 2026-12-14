import { Vector3 } from 'three'

// 每个输入源分别计时，掌心方向、手指伸展、停留时间同时满足才发出邀请。
export class PalmOffer {
  open = false
  locked = false
  closedAt = -Infinity
  since = null
  origin = new Vector3()
  sample(hand, now) {
    const up =
      hand.tracked &&
      hand.palmUp > (this.open ? 0.56 : 0.74) &&
      hand.extended >= 3 &&
      Number.isFinite(hand.gap) &&
      hand.gap > 0.037
    if (!up) {
      if (this.open) this.closedAt = now
      if (now - this.closedAt > 280) this.locked = false
      this.since = null
    }
    this.open = up
    return up
  }
  progress(palm, now, allowed) {
    if (!allowed || !this.open || this.locked) {
      this.since = null
      return 0
    }
    if (this.since === null || palm.distanceTo(this.origin) > 0.043) {
      this.since = now
      this.origin.copy(palm)
    }
    return Math.min(1, (now - this.since) / 520)
  }
}
