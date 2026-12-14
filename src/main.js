import * as T from 'three'
import { group, v } from './shapes'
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
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(27, 1, 0.01, 100)
const world = group(scene)
// 放置小屋前也需要照亮手部模型。
scene.add(new T.HemisphereLight(0xfff7ec, 0xffd2bc, 2.018))
const key = new T.DirectionalLight(0xfff0da, 2.065)
key.position.set(-4, 8, 5)
key.castShadow = true
key.shadow.mapSize.set(1536, 1536)
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.1, far: 30 })
key.shadow.normalBias = 0.014
key.shadow.bias = -0.00037
key.shadow.radius = 4
scene.add(key, key.target)
const rim = new T.DirectionalLight(0xffebbe, 2.611)
rim.position.set(3, 4, -6)
scene.add(rim, rim.target)
const env = room(world),
  person = keeper(world),
  pet = hamster(world)
const game = behavior(pet, person, env.ride)
let yaw = 0,
  pitch = 0.181,
  zoom = 1,
  aspect = 1,
  mobile = false
function reset() {
  yaw = 0
  pitch = 0.181
  zoom = 1
}
controls(game.act, reset)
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
let widen = 0
function view() {
  const height = 5.41 * Math.max(1, Math.pow(1.49 / aspect, 0.59))
  const dist = ((1 + 0.38 * widen) * height) / (2 * Math.tan((27 * Math.PI) / 360)) / zoom
  const target = v(0, 1.216 - 1.22 * widen + (height - 5.4) * 0.122, 0)
  camera.position
    .set(
      Math.sin(yaw) * Math.cos(pitch + 0.064 * widen),
      Math.sin(pitch + 0.064 * widen),
      Math.cos(yaw) * Math.cos(pitch + 0.064 * widen),
    )
    .multiplyScalar(dist)
    .add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const fit = T.MathUtils.clamp((1.4 - aspect) / 0.94, 0, 1)
  person.neck.position.x = -3.08 + fit * 1.29
  person.neck.position.y += fit * 0.185
  env.home.position.x = 3.94 - fit * 0.676
  const pos = pet.head
    .getWorldPosition(v())
    .add(v(0.422, 1.117 + 0.034 * Math.sin(performance.now() / 391), 0))
    .project(camera)
  $('bubble').style.transform =
    'translate(-50%,-50%) translate(' +
    ((pos.x + 1) * innerWidth) / 2 +
    'px,' +
    ((1 - pos.y) * innerHeight) / 2 +
    'px)'
}
const ray = new T.Raycaster(),
  pointers = new Map()
let moved = 0
const distance = () => {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
const scale = (d) => (zoom = T.MathUtils.clamp(zoom * d, 0.85, 1.62))
function attract(e) {
  const dx = (e.clientX - innerWidth / 2) / innerHeight
  const dy = e.clientY / innerHeight - 0.49
  if (Math.abs(dx) < 0.375 && Math.abs(dy) < 0.364) game.interest(dx * 3.7, dy * 3.7)
}
canvas.onpointerdown = (e) => {
  attract(e)
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  moved = pointers.size > 1 ? 9 : 0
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
  if (old) scale(distance() / old)
  else if (moved > 5) {
    yaw = T.MathUtils.clamp(yaw - dx * 0.004, -0.57, 0.57)
    pitch = T.MathUtils.clamp(pitch + dy * 0.004, 0.055, 0.617)
  }
}
canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (moved > 6) return
  ray.setFromCamera(
    { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 },
    camera,
  )
  for (const [thing, id] of [
    [pet.root, 'pet'],
    ...env.pantry.map(({ root, id }) => [root, id]),
    [env.ride.base, 'wheel'],
    [env.home, 'sleep'],
    [person.arm, 'hold'],
  ]) {
    if (
      ray.intersectObject(thing).some(({ object }) => {
        for (let node = object; node; node = node.parent) if (!node.visible) return false
        return !object.material.transparent
      })
    ) {
      game.act(id)
      return
    }
  }
}
canvas.onwheel = (e) => scale(Math.exp(-e.deltaY * 0.001))
const xr = initXR({ scene, world, renderer, env, game, person, pet, resize })
let last = 0
renderer.setAnimationLoop((now, frame) => {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  const state = game.update(dt, !!frame, mobile && !frame)
  const wide = state.mode === 'hold' && (!state.onHand || state.lift < 0.94)
  widen = T.MathUtils.damp(widen, wide ? 1 : 0, 4.5, dt)
  if (frame) xr.update(frame, state)
  else view()
  renderer.render(scene, camera)
})
