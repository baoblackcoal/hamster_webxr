import * as T from 'three'
import { cradle } from './hands'
import { lens } from './lens'
import { firstPerson } from './first-person'
import { $ } from '../ui'
import { overviewSpan } from '../platform'

const { damp, lerp, clamp } = T.MathUtils
const v = (...x) => new T.Vector3(...x)
export function director({ scene, world, renderer, pet, person, env }) {
  person.g.visible = false
  const hands = cradle(world)
  const draw = lens(renderer, scene, pet)
  const first = firstPerson(renderer, scene, pet)
  let framing = 0,
    span = 0,
    angle = 0,
    tilt = 0.23,
    visitor = 0,
    visitUntil = 0
  const target = v(0, 1.55, 0)
  const data = document.body.dataset
  const mood = $('bubble')
  function welcome(ms = 4200) {
    visitUntil = performance.now() + ms
  }
  function view(camera, state, dt, { yaw, pitch, zoom, panorama }) {
    const { mode, pose, onHand, sleeping, stage } = state
    const aspect = camera.aspect
    const palm = mode === 'hold' && onHand
    const sleepingInNest = mode === 'sleep' && stage !== 'leaving'
    const defending = stage === 'scratch' || stage === 'frown'
    const near = mode === 'pet' || mode === 'feed' || mode === 'carry' || !!pose.withdraw
    const run = mode === 'wheel' || mode === 'dig'
    const traveling = mode === 'hold' && !onHand
    const landscape = aspect >= 1
    const crowd = clamp(1.3 - aspect, 0, 1)
    const welcomeMode =
      performance.now() < visitUntil &&
      !defending &&
      !palm &&
      !traveling &&
      !near &&
      !sleepingInNest
    visitor = damp(visitor, welcomeMode || mode === 'wheel' ? 1 : 0, 3.1, dt)
    person.wave(welcomeMode ? visitor : 0)
    person.g.visible = !palm && (visitor > 0.004 || near || traveling)
    person.g.position.x = 0
    person.neck.position.x = -3.2 + crowd * 1.57
    person.neck.position.y += 0.075
    person.g.position.y = (visitor - 1) * 4.8
    person.neck.rotation.x -= 0.11 * visitor
    // 喂食、抚摸时只让手入镜，袖子始终连接到画外。
    if (near || traveling) {
      person.g.position.y = 0
      person.neck.visible = false
      person.arm.visible = true
    } else {
      person.neck.visible = true
      person.arm.visible = true
    }
    person.protect(pet, state)
    const root = pet.root.getWorldPosition(v())
    hands.visible = !!palm
    if (palm) {
      hands.position.copy(root)
      hands.position.y -= 0.128
      hands.rotation.y = yaw * 0.45 - 0.51 * (pose.sleep || 0)
    }
    if (first.active) {
      if (data.shot !== 'first') data.shot = 'first'
      return first.draw(dt, aspect)
    }
    const close = defending || palm || near || run || sleepingInNest
    const framingGoal = close ? 1 : 0
    framing = damp(framing, framingGoal, 3.6, dt)
    const wide = Math.max(6.18, 11.6 / aspect)
    let height = landscape ? Math.min(7.7, wide) : Math.min(10.1, 5.15 / aspect)
    let aim = v(root.x, 1.75, root.z)
    let elevation = 0.252,
      offset = 0
    if (welcomeMode) {
      aim.set(root.x - 0.97 + crowd * 0.48, 1.65, root.z)
      height = landscape ? 5.25 : 7.7
      elevation = 0.162
    } else if (traveling || mode === 'carry' || mode === 'return') {
      aim.copy(root).y += 0.83
      height = 5.48
      elevation = 0.43
    } else if (palm) {
      const rest = pose.sleep || 0
      aim.copy(root).add(v(-0.11 * rest, 0.81 - 0.21 * rest, 0.11 + 0.22 * rest))
      elevation = 0.235 + 0.04 * rest
      offset = -0.1 - 0.485 * rest
      height = lerp(3.0, 2.79, rest)
    } else if (defending) {
      aim.copy(root).add(v(-0.06, 1.02, 0.12))
      height = 3.27
      elevation = 0.145
      offset = -0.28
    } else if (near) {
      aim.copy(root).add(v(-0.11, 1.22, 0.16))
      height = mode === 'feed' ? 2.78 : 2.7
      elevation = 0.163
      offset = mode === 'pet' ? -0.62 : -0.28
    } else if (run) {
      aim.copy(root).add(v(0, 0.94, 0))
      height = mode === 'wheel' ? 4.26 : 3.85
      offset = mode === 'wheel' ? -0.175 : -0.34
      elevation = mode === 'wheel' ? 0.14 : 0.37
    } else if (sleepingInNest) {
      aim.copy(root).add(v(0, 0.84, 0.26))
      height = stage === 'entering' ? 4.35 : 3.23
      offset = -0.46
      elevation = 0.115
    } else if (['forage', 'sniff', 'roam', 'cache', 'chase'].includes(mode)) {
      aim.copy(root).add(v(0, 1.11, 0.14))
      height = mode === 'forage' ? 3.92 : 5.31
      elevation = 0.264
    }
    if (!landscape && close) height = Math.max(height, 2.44 / aspect)
    if (!landscape && traveling) height = Math.max(height, 3.45 / aspect)
    const speed = traveling ? 7.5 : mode === 'carry' ? 12 : pose.walk > 0.05 ? 6.4 : 3.4
    // 两块面板保持展开时，给左侧寻食区和右上方的屋顶留出视线。
    const menu = !$('drawer').hidden,
      eyes = !$('binoculars').hidden
    const expanded = panorama > 0 && (menu || eyes)
    const whole = overviewSpan(aspect)
    const margin = expanded && landscape ? clamp((2.05 - aspect) * 0.47, 0.08, 0.28) : 0
    const size = lerp(height, whole * (1 + margin), panorama)
    if (span === 0) span = size
    span = damp(span, size, speed, dt)
    const center = v(0, 0.25, 1.3)
    if (expanded) {
      center.y += whole * (landscape ? 0.162 : 0.117)
      if (landscape && menu) center.x = -1.45
    }
    target.lerp(aim.lerp(center, panorama), 1 - Math.exp(-speed * dt))
    angle = damp(angle, offset * (1 - panorama), 3.4, dt)
    tilt = damp(tilt, lerp(elevation, 0.61, panorama), 3.6, dt)
    const a = yaw + angle,
      b = clamp(tilt + pitch - 0.181, 0.048, 1.15)
    camera.position
      .set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
      .multiplyScalar(span / (2 * Math.tan((camera.fov * Math.PI) / 360)) / zoom)
      .add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const head = pet.head.getWorldPosition(v()).project(camera)
    const label = sleeping
      ? '☾'
      : mode === 'pet'
        ? '♡'
        : state.mood === '生气'
          ? '！'
          : state.mood === '困倦'
            ? 'Zz'
            : ''
    if (mood.textContent !== label || mood.childElementCount) mood.textContent = label
    mood.style.transform =
      'translate(-50%,-50%) translate(' +
      clamp(((head.x + 1) * innerWidth) / 2 - (0.74 * innerHeight) / span, 42, innerWidth - 42) +
      'px,' +
      clamp(((1 - head.y) * innerHeight) / 2 - (0.61 * innerHeight) / span, 65, innerHeight - 72) +
      'px)'
    const shot = palm
      ? 'palm'
      : sleepingInNest
        ? 'nest'
        : near
          ? 'touch'
          : run
            ? 'play'
            : welcomeMode
              ? 'greet'
              : 'garden'
    if (data.shot !== shot) data.shot = shot
    const rest = pose.sleep || 0
    if (palm && rest > 0.62) {
      const center = pet.head.getWorldPosition(v()).project(camera)
      mood.style.transform =
        'translate(-50%,-50%) translate(' +
        ((1 + center.x) * innerWidth * 0.5 - (0.24 * innerHeight) / span) +
        'px,' +
        Math.max(70, (1 - center.y) * innerHeight * 0.5 - (0.91 * innerHeight) / span) +
        'px)'
    }
    draw(camera, (4.5 + framing * 11 + rest * 15) * (1 - 0.92 * panorama), rest)
  }
  return {
    first,
    view,
    welcome,
    hide() {
      hands.visible = false
      person.g.position.y = 0
      person.neck.visible = person.arm.visible = true
    },
  }
}
