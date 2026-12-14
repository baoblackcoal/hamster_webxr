import { pouchLoads } from '../src/pouches'
import * as T from 'three'
import { hamster } from '../src/hamster'
import { illuminate } from '../src/light'
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector('canvas'),
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
})
renderer.setSize(627, 627)
renderer.setPixelRatio(2)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene()
illuminate(scene)
const pet = hamster(scene)
const floor = new T.Mesh(
  new T.PlaneGeometry(80, 80),
  new T.ShadowMaterial({ opacity: 0.22, color: 0x783410 }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
window.shot = (view) => {
  const r = view === 'paws' ? 0.39 : view === 'feet' ? 0.56 : 1.19
  const y = view === 'paws' ? 0.884 : view === 'feet' ? 0.326 : 1.065
  const camera = new T.OrthographicCamera(-r, r, r, -r, 0.1, 30)
  const az = view === 'side' ? 0.98 : view === 'back' ? 2.6 : view === 'paws' ? 0.175 : 0
  camera.position.set(10 * Math.sin(az), y + (view === 'feet' ? 1.88 : 0.46), 10 * Math.cos(az))
  camera.lookAt(0, y, 0)
  const eat = ['idle', 'back', 'rest', 'nap', 'run', 'emptyNap'].includes(view) ? 0 : 1
  const asleep = view === 'nap' || view === 'emptyNap'
  pet.pose(0, {
    cheeks:
      typeof view === 'number'
        ? pouchLoads([-1, 1, -1].slice(0, view))
        : Array(2).fill(view === 'half' ? 0.5 : ['rest', 'nap', 'run'].includes(view) ? 1 : eat),
    sleep: asleep ? 1 : 0,
    low: asleep ? 0.56 : view === 'run' ? 0.84 : 0,
    walk: view === 'run' ? 1 : 0,
    kind: 'feed',
    bite: eat,
    foodSize: eat,
  })
  renderer.render(scene, camera)
  const ppm = 627 / (r * 2)
  const width = (name) => {
    const o = scene.getObjectByName(name)
    if (!o) return null
    const p = new T.Vector3()
    let left = Infinity,
      right = -Infinity
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld)
      left = Math.min(left, p.x)
      right = Math.max(right, p.x)
    }
    return Math.round((right - left) * ppm)
  }
  const sep = (name) => {
    const pts = scene
      .getObjectsByProperty('name', name)
      .map((o) => o.getWorldPosition(new T.Vector3()).x)
    return Math.round((Math.max(...pts) - Math.min(...pts)) * ppm)
  }
  const head = scene.getObjectByName('mochi-head')
  const p = new T.Vector3()
  let clearance = Infinity
  for (let i = 0; i < head.geometry.attributes.position.count; i++) {
    head.getVertexPosition(i, p).applyMatrix4(head.matrixWorld)
    clearance = Math.min(clearance, p.y)
  }
  return {
    clearance,
    face: width('mochi-head'),
    body: width('mochi-body'),
    eyes: sep('eye'),
    ears: sep('ear'),
    feet: sep('foot'),
    seed: width('seed-shell'),
    claws: scene.getObjectsByProperty('name', 'claw').length,
  }
}
