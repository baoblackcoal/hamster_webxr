import { front, onPlatform } from './platform.js'
import { Vector3, MathUtils } from 'three'

const v = (...a) => new Vector3(...a)
const smooth = MathUtils.smoothstep
const floor = -0.035
const rest = v(-1.48, 0.5, front - 0.92),
  raised = v(-0.17, 1.06, 0.45)
const jumps = new Set(['down', 'onto', 'off', 'up', 'miss'])
const gravity = 9.81 / 0.062

// 所有坐标以垫子中心为原点。跳跃起点固定，中途收手时先落地再决定走向。
export function journey(origin = v(), path) {
  let phase = 'approach',
    age = 0,
    duration = 0,
    returning = false,
    lost = false
  let angle = -0.12,
    stride = 0,
    groundWalk = 0,
    side = 1,
    raisedBy = 0,
    last = ''

  let access,
    walked = 0
  const pos = origin.clone(),
    from = v(),
    to = v(),
    edge = v(),
    landing = v(),
    palm = rest.clone(),
    goal = v()
  const heading = (target) => Math.atan2(target.x - pos.x, target.z - pos.z)
  function turn(yaw, dt) {
    const d = yaw - angle
    angle += MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -dt * 9, dt * 9)
  }
  function begin(id, target) {
    phase = id
    age = 0
    if (target) {
      from.copy(pos)
      to.copy(target)
      // 根据高度差选取顶点，按重力推算起跳速度和落地时间。
      const apex = Math.max(from.y, to.y) + (id === 'miss' ? 0 : id === 'onto' ? 0.82 : 0.57)
      duration =
        Math.sqrt((2 * (apex - from.y)) / gravity) + Math.sqrt((2 * (apex - to.y)) / gravity)
      duration = Math.max(0.01, duration)
    }
  }
  function update(dt, xr, contact, cancel, disconnected) {
    age += dt
    if (cancel) returning = true
    if (disconnected) lost = returning = true
    if (xr && contact && !lost) palm.copy(contact)
    if (!xr) palm.lerpVectors(rest, raised, smooth(raisedBy, 0, 1))
    if (!last || (xr && contact && phase === 'approach' && age < 0.18)) {
      side = palm.x > 0 ? -1 : 1
      edge.set(side * 0.49, 0, front - 0.56)
      if (path) {
        edge.z = front - 0.89
        if (!walked) access = path(edge)
      }
      landing.set(side * 0.67, floor, front + 0.55)
    }
    last = phase
    const pose = {}
    let walk = 0,
      caption = '',
      inAir = false
    const step = (target, speed = 3.65) => {
      const dx = target.x - pos.x,
        dz = target.z - pos.z,
        n = Math.hypot(dx, dz)
      if (n < 0.005) return true
      turn(heading(target), dt)
      const alignment = (Math.sin(angle) * dx + Math.cos(angle) * dz) / n
      const distance = Math.min(n, speed * dt * Math.max(0, alignment))
      pos.x += (dx * distance) / n
      pos.z += (dz * distance) / n
      if (phase === 'floor' || phase === 'back') pos.y = onPlatform(pos.x, pos.z) ? 0 : floor
      stride += distance * 5.3
      if (phase === 'floor') groundWalk += distance
      walk = Math.min(1, distance / Math.max(dt * 2.6, 0.001))
      return n - distance < 0.005
    }
    const nearFloor = palm.y < 2.72 && palm.y > -0.65
    const inReach = Math.hypot(palm.x, palm.z) < 10 && palm.z > 1.45
    const cue =
      palm.y >= 2.72
        ? '把手放低些，靠近垫子'
        : palm.y <= -0.65
          ? '把手抬到垫子旁'
          : '把手移到垫子前方'
    if (phase === 'approach') {
      caption = '先到垫子边看看'
      if (returning) begin('home')
      else if (access) {
        walked = Math.min(access.lengthXZ, walked + dt * 3.65)
        const p = access.at(walked / (access.lengthXZ || 1))
        pos.set(p.x, 0, p.z)
        turn(p.heading, dt)
        stride += dt * 19
        walk = 1
        if (walked >= access.lengthXZ) begin('down', landing)
      } else if (step(edge)) begin('down', landing)
    } else if (phase === 'floor') {
      caption = '哒哒哒，跑到手边'
      if (returning) begin('back')
      else {
        // 将最后一步留给小跳，掌心移动时只在地面追随它。
        // 掌心可能伸到扩大后的垫面内，走到离掌心一步的地方再跳。
        const nearZ = Math.max(palm.z, Math.min(front + 0.1, palm.z + 1.07))
        goal.set(palm.x, onPlatform(palm.x, nearZ) ? 0 : floor, nearZ)
        if (!inReach) goal.set(0, floor, front + 0.57)
        const d = pos.distanceTo(goal)
        const gap = Math.hypot(pos.x - palm.x, pos.z - palm.z)
        if (groundWalk < 0.87 && gap < 1.65) {
          step(goal.set(landing.x - side * 1.1, floor, front + 0.49))
        } else if (d > 0.12 && (gap > 1.24 || age < 0.32)) {
          step(goal)
        } else {
          turn(heading(palm), dt)
          pose.sniff = 0.38
          if (!nearFloor || !inReach || (!contact && xr)) caption = cue
          else if (age > 0.32 && gap < 2.46) begin('onto', palm)
        }
      }
    } else if (phase === 'palm') {
      if (!xr) {
        raisedBy = MathUtils.clamp(raisedBy + ((returning ? -1 : 1) * dt) / 0.8, 0, 1)
        palm.lerpVectors(rest, raised, smooth(raisedBy, 0, 1))
      }
      pos.copy(palm)
      turn(-0.13, dt)
      caption = '在手心里闻一闻'
      if (returning) {
        caption = '先放低手掌，再跳下去'
        if (lost || (!xr && raisedBy === 0) || (xr && nearFloor && inReach)) {
          // 返回时向垫子方向跳下，留出一段沿着垫边跑的距离。
          goal.set(
            palm.x + side * 0.5,
            floor,
            Math.max(Math.min(front + 0.17, palm.z + 1.21), palm.z - 0.94),
          )
          if (goal.distanceTo(landing) < 1.05) goal.x = landing.x - side * 1.18
          if (onPlatform(goal.x, goal.z)) goal.y = 0
          begin('off', goal)
        } else if (xr) caption = cue
      }
    } else if (phase === 'back') {
      caption = '沿着垫边跑回去'
      if (step(landing, 4.15)) begin('up', edge)
    } else if (phase === 'home') {
      caption = '回到刚才的地方'
      if (access && walked > 0) {
        walked = Math.max(0, walked - dt * 4.1)
        const p = access.at(walked / (access.lengthXZ || 1))
        pos.set(p.x, 0, p.z)
        turn(p.heading + Math.PI, dt)
        stride += dt * 21
        walk = 1
      } else if (step(origin, 4.1)) {
        turn(-0.12, dt)
        if (Math.cos(angle + 0.12) > 0.97) begin('done')
      }
    } else if (jumps.has(phase)) {
      caption = {
        down: '跳下小垫子',
        onto: '蹬腿，跳上手心',
        off: '轻轻跳到地上',
        up: '跳回小垫子',
        miss: '先落地，再试一次',
      }[phase]
      const prep = phase === 'miss' ? 0 : 0.13
      const time = MathUtils.clamp(age - prep, 0, duration),
        f = time / duration
      if (
        phase === 'onto' &&
        age < prep &&
        (returning || (xr && !contact) || palm.distanceTo(to) > 0.72)
      )
        begin(returning ? 'back' : 'floor')
      else {
        if (phase === 'onto' && palm.distanceTo(to) < 0.54 && palm.distanceTo(from) < 3.32)
          to.lerp(palm, 0.5)
        if (age < prep + duration) turn(heading(to), dt)
        pos.lerpVectors(from, to, f)
        pos.y += 0.5 * gravity * time * (duration - time)
        inAir = f > 0 && f < 1
        pose.jump = Math.sin(Math.PI * f)
        pose.pitch = (2 * f - 1) * pose.jump * 0.52
        pose.crouch =
          age < prep ? Math.sin((age / prep) * Math.PI) : 1 - smooth(age - prep - duration, 0, 0.14)
        if (inAir) pose.crouch = 0
        if (phase === 'onto' && f >= 1) {
          if (palm.distanceTo(pos) > 0.46 || lost || (xr && !contact)) {
            goal.set(pos.x, floor, pos.z)
            begin('miss', goal)
          } else {
            pos.copy(palm)
            begin('palm')
          }
        } else if (age >= prep + duration + 0.12) {
          if (phase === 'up') begin('home')
          else if (phase === 'off' || returning) begin('back')
          else begin('floor')
        }
      }
    }
    pose.walk = walk
    pose.stride = stride
    pose.low = 0.76 * walk + 0.44 * (pose.crouch || 0) + 0.28 * (pose.jump || 0)
    const onHand = phase === 'palm'
    if (onHand) pose.low = 0.18 * (1 - smooth(age, 0, 0.3))
    return {
      phase,
      age,
      pos,
      palm,
      pose,
      angle,
      onHand,
      caption,
      returning,
      inAir,
      done: phase === 'done',
    }
  }
  return { update }
}
