import { MathUtils, Vector3 } from 'three'

export const labels = {
  walk: '沿墙走',
  hurry: '小跑',
  sniff: '闻一闻',
  approach: '靠近瓜子',
  turn: '拐弯',
  eat: '嗑瓜子',
  finish: '吃饱啦',
  search: '找瓜子',
  avoid: '避让',
  detour: '绕行',
  resume: '回到围栏',
}
const { smoothstep, damp, clamp } = MathUtils
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const nose = new Vector3(),
  direction = new Vector3(),
  edge = new Vector3(),
  offset = new Vector3()

export function explore(pet, home) {
  const { corners, constrain, reach, spawn, route } = home
  const pos = pet.pivot.position
  let leg,
    food,
    grip,
    eaten,
    action,
    age,
    clock,
    steps,
    speed,
    bump,
    avoidance,
    history,
    plan,
    move,
    moveUntil,
    seen,
    done,
    path,
    anchor,
    survey,
    travelled
  function change(next) {
    if (action === next) return
    action = next
    age = 0
    history.push(next)
    if (history.length > 5) history.shift()
  }
  function reset() {
    pos.copy(corners[0])
    pet.root.rotation.y = Math.PI / 2
    leg = eaten = clock = steps = age = speed = bump = avoidance = seen = moveUntil = 0
    food = grip = action = null
    plan = 'patrol'
    move = 'walk'
    done = false
    history = []
    path = []
    anchor = null
    survey = 0
    travelled = 0
    spawn(pos, true)
    change('search')
  }
  reset()
  const perimeter = corners.reduce((d, p, i) => d + p.distanceTo(corners[(i + 1) % 4]), 0)
  function update(dt, eyes) {
    clock += dt
    age += dt
    const from = corners[leg % 4],
      to = corners[(leg + 1) % 4]
    edge.subVectors(to, from).normalize()
    const along = (p) => offset.subVectors(p, from).dot(edge)
    const length = from.distanceTo(to)
    const remaining = length - travelled
    const pose = {}
    let yaw = pet.root.rotation.y,
      spin = 0
    if (done) {
      pose.joy = 0.6 + 0.18 * Math.sin(age * 3)
      pose.wash = smoothstep(age, 1, 1.5) * (1 - smoothstep(age, 3, 4))
      pose.turn = 0.18 * Math.sin(age * 2)
    } else if (grip) {
      const hand = smoothstep(age, 0.36, 0.66)
      grip(hand)
      pose.low = 0.9 * (1 - smoothstep(age, 0.38, 0.95))
      pose.sniff = 0.36 * (1 - hand)
      pose.bite = smoothstep(age, 0.22, 0.65) * (1 - smoothstep(age, 2.42, 2.8))
      pose.foodSize = hand * (1 - smoothstep(age, 0.99, 2.46))
      pose.kind = 'feed'
      pose.joy = smoothstep(age, 2.4, 2.9)
      if (age >= 2.95) {
        eaten++
        grip = null
        food = null
        moveUntil = 0
        if (eaten < 3) spawn(pos)
        // 离开围栏取食之后回到原来走到的那段，不能用取食的往返路程抵扣巡圈。
        if (leg >= 4 && eaten === 3) anchor = corners[0]
        else {
          anchor = from.clone().addScaledVector(edge, travelled)
        }
        path = route(pos, anchor) || []
        survey = eaten < 3 ? Math.PI * 2 : 0
        change('search')
      }
    } else {
      // 只依据图像锁定瓜子。接近鼻尖后会离开视野，保留该次观测直到拾取。
      if (!food && eaten < 3 && eyes.food) {
        const way = route(pos, eyes.food, true)
        if (way) {
          food = eyes.food.clone()
          path = way
          anchor = null
          survey = 0
          seen++
        }
      }
      while (path.length && path[0].distanceTo(pos) < 0.045) path.shift()
      if (!path.length && anchor) {
        anchor = null
        if (leg >= 4 && eaten === 3) {
          done = true
          change('finish')
        }
      }
      const atFood = food && !path.length
      const target = path[0] || food || to
      direction.subVectors(target, pos)
      const distance = direction.length()
      const delta = wrap(Math.atan2(direction.x, direction.z) - yaw)
      const turning = survey > 0 || Math.abs(delta) > 0.39
      const choice = clock < moveUntil ? move : null
      const sniff = choice === 'sniff'
      const tracking = plan === 'seek' || choice === 'approach'
      const careful = plan === 'inspect'
      const gap = atFood || done ? 0 : distance
      if (survey > 0) {
        spin = Math.min(survey, dt * 3.4)
        survey -= spin
      } else spin = clamp(delta, -dt * 3.1, dt * 3.1)
      pet.root.rotation.y = yaw += spin
      const pace =
        choice === 'hurry'
          ? 1.78
          : choice === 'walk'
            ? 1.32
            : tracking
              ? 1.54
              : careful
                ? 0.99
                : plan === 'home'
                  ? 1.7
                  : 1.42
      const blocked = !turning && eyes.front < 1.42 && remaining > 0.48
      if (blocked && action !== 'avoid') avoidance++
      const brake = clamp((eyes.front - 1.1) / 0.95, 0.25, 1)
      const desired = (turning ? 0 : sniff ? 0.16 : pace) * brake * clamp(gap * 2.4, 0.18, 1)
      speed = damp(speed, desired, turning ? 18 : 8, dt)
      const step = turning ? 0 : Math.min(speed * dt, Math.max(0, gap))
      pos.x += Math.sin(yaw) * step
      pos.z += Math.cos(yaw) * step
      if (!food && !anchor && !done) travelled = clamp(Math.max(travelled, along(pos)), 0, length)
      if (constrain(pos)) {
        bump++
        speed = 0
      }
      change(
        done
          ? 'finish'
          : survey > 0
            ? 'search'
            : turning
              ? 'turn'
              : blocked
                ? 'avoid'
                : sniff
                  ? 'sniff'
                  : food
                    ? path.length > 1
                      ? 'detour'
                      : 'approach'
                    : anchor
                      ? 'resume'
                      : pace > 1.6
                        ? 'hurry'
                        : 'walk',
      )
      pose.sniff = sniff ? 0.44 : food ? 0.26 : 0.12
      pose.turn = (careful ? 0.24 : 0.08) * Math.sin(clock * 3.1)
      pose.tilt = 0.04 * Math.sin(clock * 2)
      if (atFood && Math.abs(delta) < 0.1) {
        nose.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(0.89).add(pos)
        grip = reach(nose)
        if (grip) {
          change('eat')
          speed = 0
          pose.low = 0.9
        } else {
          food = null
          survey = Math.PI * 2
        }
      } else if (!done && !food && !anchor && !path.length && distance < 0.12) {
        leg++
        travelled = 0
        speed = 0
        if (leg >= 4 && leg % 4 === 0 && eaten === 3) {
          done = true
          change('finish')
        } else change('turn')
      }
    }
    const walk = clamp(speed * 0.76 + (Math.abs(spin) / Math.max(0.001, dt)) * 0.28, 0, 1)
    steps += dt * (4 + walk * 13)
    pose.walk = walk
    pose.stride = steps
    pose.low ??= walk * 0.78
    pet.pose(clock, pose)
    let covered = 0
    for (let i = 0; i < Math.min(4, leg); i++)
      covered += corners[i].distanceTo(corners[(i + 1) % 4])
    if (leg < 4) covered += travelled
    const progress = leg >= 4 ? 100 : Math.min(99, Math.round((100 * covered) / perimeter))
    return {
      action,
      label: labels[action],
      eaten,
      seen,
      progress,
      done,
      leg: Math.min(leg, 4),
      available: home.available,
      spawned: home.spawned,
      avoidance,
      bump,
      food: !!food,
      corner: remaining < 1.65,
    }
  }
  return {
    reset,
    update,
    history: () => history.slice(),
    bearing: () => pet.root.rotation.y,
    strategy(id) {
      plan = id
    },
    choose(id, bearing) {
      if (done || grip || Math.abs(wrap(pet.root.rotation.y - bearing)) > 0.65) return false
      if (id === 'approach' && !food) return false
      move = id
      moveUntil = clock + (id === 'sniff' ? 0.68 : 2.3)
      return true
    },
    clear() {
      moveUntil = 0
      plan = 'patrol'
    },
  }
}
