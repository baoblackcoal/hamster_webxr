import { homeReactions } from './home-reactions'
import { feedingSide } from './pouches'
import { overviewSpan } from './platform'
import * as T from 'three'
import { illuminate } from './light'
import { group, v } from './shapes'
import { serving } from './food'
import { room } from './room'
import { keeper } from './person'
import { hamster } from './hamster'
import { behavior } from './behavior'
import { controls, $ } from './ui'
import { initXR } from './xr'
const canvas = $('stage')
const renderer = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  powerPreference: 'high-performance',
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.xr.enabled = true
// 网页全景拉远后增加深度精度，进入头显时保留厘米级近距离手部追踪视野。
for (const [event, near] of [
  ['sessionstart', 0.01],
  ['sessionend', 0.5],
]) {
  renderer.xr.addEventListener(event, () => {
    camera.near = near
    camera.updateProjectionMatrix()
  })
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(27, 1, 0.5, 180)
const world = group(scene)
// 放置小屋前也需要照亮手部模型。
illuminate(scene)
const env = room(world),
  person = keeper(world),
  pet = hamster(world)
const game = behavior(pet, person, env)
const garden = document.body.classList.contains('garden')
  ? (await import('./garden/index')).createGarden({
      scene,
      world,
      renderer,
      env,
      pet,
      person,
      game,
    })
  : null
if (!garden) homeReactions(game, pet, world)
const first = garden?.camera.first
let yaw = 0,
  pitch = 0.181,
  zoom = 1,
  aspect = 1,
  mobile = false
let overview = false
function setOverview(on) {
  overview = on
  const button = $('overview')
  button.setAttribute('aria-pressed', on)
  button.title = button.ariaLabel = on ? '回到栗子身边' : '查看整个活动台'
}
$('overview').onclick = () => {
  if (first?.active) first.toggle(false)
  const next = !overview
  reset()
  setOverview(next)
  if (!next) game.approach()
}
function reset() {
  if (first?.active) return first.reset()
  setOverview(false)
  yaw = 0
  pitch = 0.181
  zoom = 1
}
controls(game.act, reset)
game.initStock()
// 初次见面和重新回到页面。
game.approach()
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !renderer.xr.isPresenting) game.approach()
})
function resize() {
  if (renderer.xr.isPresenting) return
  aspect = innerWidth / innerHeight
  mobile = aspect < 0.95
  camera.aspect = aspect
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize', resize)
let widen = 0,
  bedside = 0,
  panorama = 0
function view(lookout) {
  const height = 5.85 * Math.max(1, Math.pow(1.49 / aspect, 0.59))
  const span = T.MathUtils.lerp((1 + 0.49 * widen) * height, overviewSpan(aspect), panorama)
  const dist = span / (2 * Math.tan((27 * Math.PI) / 360)) / zoom
  const elevation = T.MathUtils.lerp(
    pitch + 0.072 * widen,
    Math.min(1.1, pitch + 0.31 + 0.12 * Math.max(0, 1 - aspect)),
    panorama,
  )
  const target = v(0, 1.216 - 1.22 * widen + (height - 5.4) * 0.122, 0)
  target.x = pet.pivot.position.x * (1 - 0.18 * bedside - 0.23 * widen)
  target.z = pet.pivot.position.z * (1 - 0.52 * widen) + 0.64 * bedside + 0.85 * widen
  target.lerp(v(0, 0.26, 1.42), panorama)
  camera.position
    .set(
      Math.sin(yaw) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(yaw) * Math.cos(elevation),
    )
    .multiplyScalar(dist * (1 - 0.2 * bedside * (1 - panorama)))
    .add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const fit = T.MathUtils.clamp((1.4 - aspect) / 0.94, 0, 1)
  person.neck.position.x = -3.08 + fit * 1.29 + 0.21 * lookout
  person.neck.position.y += fit * 0.185 - 0.12 * lookout
  const pos = pet.head
    .getWorldPosition(v())
    .add(v(0.422, 1.117 + 0.39 * panorama + 0.034 * Math.sin(performance.now() / 391), 0))
    .project(camera)
  $('bubble').style.transform =
    'translate(-50%,-50%) translate(' +
    ((pos.x + 1) * innerWidth) / 2 +
    'px,' +
    ((1 - pos.y) * innerHeight) / 2 +
    'px) scale(' +
    (1 - 0.33 * panorama) +
    ')'
}
const preview = serving(world)
const matPlane = new T.Plane(v(0, 1, 0), 0)
function dragFood(e, drop = false) {
  aim(e)
  const point = ray.ray.intersectPlane(matPlane, v())
  const id = drag.item.id
  if (drop) {
    preview.show(null)
    const hit = hits(pet.root)
    if (hit) game.act(id, true, null, feedingSide(pet, hit.point))
    else if (point) game.supplies.place(point)
    game.supplies.release()
    document.body.dataset.pickup = ''
  } else if (point) {
    document.body.dataset.pickup = id
    const hit = hits(pet.root)
    if (hit) {
      pet.mouth.getWorldPosition(preview.position)
      if (id === 'feed') preview.position.lerp(hit.point, 0.45)
    } else preview.position.copy(point).y = 0.35
    preview.scale.setScalar(id === 'feed' ? 1.2 : 1.77)
    game.offerPosition?.(preview.position)
    preview.show(id)
  }
}
const ray = new T.Raycaster(),
  pointers = new Map()
let moved = 0,
  drag = null
function aim(e) {
  ray.setFromCamera(
    { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 },
    first?.active ? first.camera : camera,
  )
}
function hits(object) {
  if (first?.active && object === pet.root) return
  return ray.intersectObject(object).find(({ object }) => {
    for (let n = object; n; n = n.parent) if (!n.visible) return false
    return !object.material.transparent
  })
}
function dragPet(e) {
  aim(e)
  const point = v()
  if (hits(env.ride.base)) {
    point.copy(env.ride.base.position).add(v(0, 0.68, 0.23))
  } else if (hits(env.soil.root)) {
    point.copy(env.soil.root.position).y = 0.57
  } else if (hits(env.home)) {
    point.set(0, 0.36, 1.75).applyQuaternion(env.home.quaternion).add(env.home.position)
  } else {
    if (!ray.ray.intersectPlane(drag.plane, point)) return
    point.add(drag.offset)
    point.y = Math.max(point.y, 0.36)
  }
  game.move(point)
}
function cancel() {
  if (drag?.item) {
    preview.show(null)
    game.supplies.release()
    document.body.dataset.pickup = ''
  } else if (drag?.active) game.drop({ cancel: true })
  drag = null
}
const distance = () => {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
function scale(d) {
  if (first?.active) return first.scale(d)
  const before = zoom
  zoom = T.MathUtils.clamp(zoom * d, 0.85, 1.62)
  if (before < 1.2 && zoom >= 1.2) game.approach()
}
let closeToPet = false
canvas.onpointerleave = () => {
  closeToPet = false
  garden?.pointer(null)
}
function attract(e) {
  if (first?.active) return
  if (garden) {
    aim(e)
    const p = pet.head.getWorldPosition(v())
    garden.pointer(
      ray.ray.at(Math.max(0, p.sub(ray.ray.origin).dot(ray.ray.direction) - 0.47), v()),
    )
  }
  const dx = (e.clientX - innerWidth / 2) / innerHeight
  const dy = e.clientY / innerHeight - 0.49
  if (Math.abs(dx) < 0.375 && Math.abs(dy) < 0.364) game.interest(dx * 3.7, dy * 3.7)
  const center = pet.head.getWorldPosition(v()).project(camera)
  const distance = Math.hypot(
    dx - (center.x * aspect) / 2,
    e.clientY / innerHeight - (1 - center.y) / 2,
  )
  if (distance > 0.34) closeToPet = false
  if (distance < 0.21 && !closeToPet) {
    closeToPet = true
    game.approach()
  }
}
canvas.onpointerdown = (e) => {
  attract(e)
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  moved = pointers.size > 1 ? 9 : 0
  if (pointers.size > 1) return cancel()
  if (first?.active) return
  aim(e)
  const hit = hits(pet.root)
  let item = null,
    nearest = hit?.distance ?? Infinity
  for (const p of env.pantry) {
    if (!p.root.visible || !game.supplies.free(p)) continue
    const d = hits(p.root)?.distance
    if (d < nearest) {
      nearest = d
      item = p
    }
  }
  if (garden?.guest) return
  if (item) drag = { id: e.pointerId, item, active: false }
  else if (hit && !game.sleeping) {
    drag = {
      id: e.pointerId,
      plane: new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(v()), hit.point),
      offset: pet.root.getWorldPosition(v()).sub(hit.point),
      active: false,
    }
  }
}
canvas.onpointermove = (e) => {
  let p = pointers.get(e.pointerId)
  if (!p) return attract(e)
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y
  const old = pointers.size === 2 ? distance() : 0
  p.x = e.clientX
  p.y = e.clientY
  moved += Math.hypot(dx, dy)
  if (drag && drag.id === e.pointerId && moved > 6) {
    if (drag.item) {
      if (!drag.active) {
        if (!game.supplies.free(drag.item)) return cancel()
        game.supplies.take(drag.item)
        drag.active = true
      }
      return dragFood(e)
    }
    if (!drag.active && !game.grab()) {
      drag = null
      return
    }
    drag.active = true
    return dragPet(e)
  }
  if (old) scale(distance() / old)
  else if (moved > 5) {
    if (first?.active) return first.look(dx, dy)
    yaw = T.MathUtils.clamp(yaw - dx * 0.004, -0.57, 0.57)
    pitch = T.MathUtils.clamp(pitch + dy * 0.004, 0.055, 0.617)
  }
}
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  cancel()
}
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (drag?.item) {
    if (drag.active) dragFood(e, true)
    else if (moved <= 6) game.act(drag.item.id, false, drag.item)
    drag = null
    return
  }
  if (drag?.active) {
    dragPet(e)
    drag = null
    game.drop()
    return
  }
  drag = null
  if (moved > 6) return
  aim(e)
  for (const [thing, id] of [
    [pet.root, 'pet'],
    ...env.pantry.map(({ root, id }) => [root, id]),
    [env.bowl, 'feed'],
    [env.soil.root, 'soil'],
    [env.ride.base, 'wheel'],
    [env.home, 'sleep'],
    [person.arm, 'hold'],
  ]) {
    if (hits(thing)) {
      if (game.supplies.labels[id] === '已用完') {
        if (id === 'water') game.act('refill-water')
        else if (id === 'feed') $('feed').click()
      } else game.act(id)
      return
    }
  }
}
canvas.onwheel = (e) => scale(Math.exp(-e.deltaY * 0.001))
const xr = initXR({
  scene,
  world,
  camera,
  display: garden?.display,
  renderer,
  env,
  game,
  person,
  pet,
  resize,
})
let last = 0
renderer.setAnimationLoop((now, frame) => {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  const state = garden?.replica(dt, mobile) || game.update(dt, !!frame, mobile && !frame)
  panorama = T.MathUtils.damp(panorama, overview ? 1 : 0, 6.5, dt)
  const wide =
    ['roam', 'dig', 'wheel', 'forage', 'return'].includes(state.mode) ||
    (state.mode === 'hold' && (!state.onHand || state.lift < 0.94))
  widen = T.MathUtils.damp(widen, wide ? 1 : 0, 4.5, dt)
  bedside = T.MathUtils.damp(
    bedside,
    !frame && state.mode === 'sleep' && state.stage !== 'leaving' ? 1 : 0,
    2.3,
    dt,
  )
  garden?.update(now, dt, state, !!frame)
  if (frame) xr.update(frame, state)
  else if (!garden) {
    view(state.lookout)
    person.protect(pet, state)
  }
  garden?.publish(now, state)
  if (!frame && garden) garden.camera.view(camera, state, dt, { yaw, pitch, zoom, panorama })
  else renderer.render(scene, camera)
})
