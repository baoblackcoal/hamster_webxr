import { Vector3, MathUtils } from 'three'

const smooth = MathUtils.smoothstep
// 屋内、屋门与垫面共用 world 局部坐标。房子可随网页布局横向调整。
export function nest(home) {
  const center = new Vector3(),
    position = new Vector3(),
    local = new Vector3(),
    start = new Vector3(),
    door = new Vector3(),
    bed = new Vector3()
  let fromDoor = false,
    route = null,
    inRoom = false,
    startAt = 0,
    progress = 0,
    rest = 0
  function targets() {
    if (route) door.copy(center)
    else door.set(0, 0, 1.82).applyQuaternion(home.quaternion).add(home.position)
    bed.set(0, 0.32, 0.08).applyQuaternion(home.quaternion).add(home.position)
  }
  function inside(point) {
    local.copy(point).sub(home.position).applyAxisAngle(up, -home.rotation.y)
    return (
      Math.abs(local.x) < 1.18 &&
      local.z > -1.1 &&
      local.z < 2.18 &&
      local.y < 2.35 &&
      local.y > -0.5
    )
  }
  function begin(point, exitPoint, approach) {
    route = approach
    if (exitPoint) center.copy(exitPoint)
    else center.set(0, 0, 0)
    fromDoor = !!point
    if (point) start.copy(point)
    else if (route) {
      const p = route.at(0)
      start.set(p.x, 0, p.z)
    } else start.set(0, 0, 0)
    inRoom =
      fromDoor && start.clone().sub(home.position).applyAxisAngle(up, -home.rotation.y).z < 1.22
    startAt = fromDoor ? 0.38 : 1.09
    progress = rest = 0
  }
  function update(age, returnAge, pose) {
    targets()
    const out = returnAge !== null
    if (!out) {
      progress = inRoom
        ? 1 + Math.min(1, age / (startAt + 0.86))
        : Math.min(2, age <= startAt ? age / startAt : 1 + (age - startAt) / 0.86)
      rest = smooth(age, startAt + 0.9, startAt + 1.82)
    }
    const p = out ? progress * (1 - smooth(returnAge, 0.4, 2.36)) : progress
    const k = out ? rest * (1 - smooth(returnAge, 0, 0.43)) : rest
    if (out) {
      // 中途唤醒也从当前位置起步，已跨过门槛时先从门洞出来。
      if (progress <= 1) position.lerpVectors(start, center, smooth(returnAge, 0.4, 2.36))
      else if (p > 1) position.lerpVectors(door, start, smooth(p, 1, progress))
      else position.lerpVectors(center, door, smooth(p, 0, 1))
    } else if (p <= 1 && route) {
      const a = route.at(smooth(p, 0, 1))
      position.set(a.x, 0, a.z)
    } else if (p <= 1) position.lerpVectors(start, door, smooth(p, 0, 1))
    else position.lerpVectors(inRoom ? start : door, bed, smooth(p, 1, 2))
    const walk = Math.abs(Math.sin(Math.PI * p))
    pose.walk = fromDoor && !out && p < 1 ? 0 : Math.min(1, walk * 1.5)
    pose.sleep = k
    pose.low = 0.65 * smooth(p, 0, 0.58) * (1 - 0.1 * k)
    pose.lift = position.y
    pose.yawn = out
      ? 0
      : smooth(age, startAt + 0.82, startAt + 1.14) *
        (1 - smooth(age, startAt + 1.26, startAt + 1.6))
    pose.sniff = 0.18 * walk
    const face = home.rotation.y
    const angle = out
      ? face
      : p < 0.94
        ? (route?.at(smooth(p, 0, 1)).heading ?? 1.61)
        : p < 1.86
          ? face + Math.PI
          : face
    return {
      position,
      angle,
      rest: k,
      caption: out
        ? '睡醒了，跑回垫子上'
        : k > 0.6
          ? '窝在棉花里睡着了，轻点唤醒'
          : p < 1
            ? '跑到小屋门口'
            : '钻进松软的棉花窝',
    }
  }
  return {
    get exit() {
      return center
    },
    inside,
    begin,
    update,
    wake() {
      start.copy(position)
      if (route && progress <= 1) center.copy(position)
    },
  }
}
const up = new Vector3(0, 1, 0)
