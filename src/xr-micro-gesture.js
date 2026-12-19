import { Quaternion, Vector3 } from "three";

const pinchGap = 0.022;
export const releaseGap = 0.032;
const swipeDistance = 0.014;
const clickSlop = 0.007;

export class PinchGesture {
  constructor() {
    this.origin = new Vector3();
    this.rotation = new Quaternion();
    this.delta = new Vector3();
    this.filtered = new Vector3();
    this.reset();
  }

  reset() {
    this.state = "blocked";
    this.lastFrame = -Infinity;
    this.nextPinch = -Infinity;
    this.target = null;
    this.pending = null;
    this.hint = null;
  }

  get active() {
    return this.state === "pinched" || this.state === "scrolled";
  }

  update(sample, now, panelOrientation, target) {
    if (
      !Number.isFinite(sample?.gap) ||
      !Number.isFinite(sample.pin?.lengthSq())
    ) {
      this.reset();
      return null;
    }
    if (now - this.lastFrame > 200) this.reset();
    this.lastFrame = now;
    const { gap, pin } = sample;
    if (gap >= releaseGap) {
      const click =
        this.state === "pinched" &&
        this.target &&
        this.target === target &&
        now - this.start >= 80;
      if (this.active) this.nextPinch = now + 120;
      this.state = "ready";
      this.pending = null;
      this.target = null;
      this.hint = null;
      return click ? { target } : null;
    }
    if (this.state === "ready" && gap <= pinchGap) {
      if (now < this.nextPinch) {
        this.state = "blocked";
        return null;
      }
      this.state = "pinched";
      this.start = now;
      this.origin.copy(pin);
      this.rotation.copy(panelOrientation).invert();
      this.filtered.set(0, 0, 0);
      this.target = target;
      return null;
    }
    if (this.state !== "pinched") return null;

    this.delta.subVectors(pin, this.origin).applyQuaternion(this.rotation);
    this.filtered.lerp(this.delta, 0.55);
    const { x: horizontal, y: vertical, z: depth } = this.filtered;
    const distance = Math.abs(horizontal);
    const aligned = distance >= 1.3 * Math.hypot(vertical, depth);
    const direction = horizontal > 0 ? "right" : "left";
    this.hint =
      this.filtered.length() > clickSlop
        ? aligned
          ? direction
          : "off-axis"
        : null;
    if (target !== this.target || this.hint) this.target = null;
    if (
      distance < swipeDistance ||
      !aligned ||
      this.delta.x * Math.sign(horizontal) < swipeDistance
    ) {
      this.pending = null;
      return null;
    }
    if (this.pending !== direction) {
      this.pending = direction;
      return null;
    }
    this.state = "scrolled";
    this.pending = null;
    return { direction };
  }
}
