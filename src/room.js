import { portion } from './food'
import * as T from 'three'
import {
  mesh,
  ball,
  group,
  cyl,
  box,
  shadow,
  seed,
  ring,
  texture,
  sides,
  PI,
  flower,
} from './shapes'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
// 合并固定装饰，减少移动端与头显每帧的绘制次数。
function batch(root) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert(),
    sets = new Map()
  root.traverse((m) => {
    if (!m.isMesh || m.material.transparent) return
    if (!sets.has(m.material)) sets.set(m.material, [])
    sets.get(m.material).push(m)
  })
  sets.forEach((items, c) => {
    if (items.length < 2) return
    const parts = items.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld))
      m.removeFromParent()
      return g
    })
    mesh(root, mergeGeometries(parts), c)
    parts.forEach((p) => p.dispose())
  })
}
function timber() {
  const map = texture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#f7c58c'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 1750; i++) {
      let y = Math.random() * h
      ctx.strokeStyle = i % 2 ? '#a34e1610' : '#fff5d320'
      ctx.lineWidth = Math.random() * 2
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(380, y + Math.random() * 34, 570, y - Math.random() * 32, w, y)
      ctx.stroke()
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#ad531d32'
      ctx.fillRect(0, i * 256, w, 3)
      ctx.fillStyle = '#fff3cf70'
      ctx.fillRect(0, i * 256 + 3, w, 3)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(2, 2)
  return map
}
function cottage(p) {
  const home = group(p, 3.69, 0, -1.56)
  home.rotation.y = -0.352
  const oak = 0xffc282,
    wood = 0xe49a57,
    red = 0xe76739
  shadow(home, 0, 0.017, 0, 5, 3.67)
  box(home, oak, 0, 0.907, 0, 2.511, 1.82, 1.923, 0.104)
  const gable = new T.Shape()
  gable.moveTo(-1.25, 0)
  gable.lineTo(0, 1)
  gable.lineTo(1.25, 0)
  mesh(
    home,
    new T.ExtrudeGeometry(gable, { depth: 1.88, bevelSize: 0.025, bevelThickness: 0.025 }),
    oak,
    0,
    1.786,
    -0.94,
  )
  for (let i = -4; i <= 4; i++)
    box(home, 0xeea666, i * 0.267, 1.01, 0.965, 0.012, 1.85 - 0.085 * Math.abs(i), 0.012)
  const dark = 0x623522
  box(home, dark, 0, 0.432, 0.99, 1.404, 0.901, 0.068)
  ball(home, dark, 0, 0.864, 0.997, 0.702, 0.698, 0.043)
  for (const j of sides) {
    box(home, wood, 0.691 * j, 0.436, 1.037, 0.157, 0.889, 0.16, 0.071)
    const roof = group(home, j * 0.702, 2.302, 0)
    roof.rotation.z = -j * 0.651
    box(roof, 0xae4d2d, 0, -0.054, 0, 1.934, 0.203, 2.405, 0.1)
    for (let i = -3; i <= 3; i++) {
      box(roof, i % 2 ? red : 0xee7645, 0, 0.059, i * 0.354, 1.997, 0.274, 0.398, 0.134)
    }
  }
  mesh(home, new T.TorusGeometry(0.69, 0.085, 16, 48, PI), wood, 0, 0.87, 1.043)
  box(home, red, 0, 2.852, 0, 0.357, 0.241, 2.506, 0.11)
  box(home, 0xd56537, 0.748, 2.649, -0.37, 0.379, 0.804, 0.42, 0.065)
  box(home, red, 0.748, 3.041, -0.37, 0.511, 0.159, 0.553, 0.052)
  flower(home, 0, 2.047, 1.045, 0.323)
  for (let i = 0; i < 13; i++)
    ball(
      home,
      i % 2 ? 0xffdd99 : 0xffeabb,
      (Math.random() - 0.5) * 1.316,
      0.064,
      1.04 + Math.random() * 0.069,
      0.165,
      0.095,
      0.172,
    )
  return home
}
export const track = { x: 1.02, z: -3.18 }
function wheel(p) {
  const base = group(p, track.x, 0, track.z)
  base.rotation.y = -0.07
  const mint = 0x73c7ae,
    honey = 0xf1aa57
  shadow(base, 0, 0.018, 0, 3.99, 1.896)
  box(base, honey, 0, 0.109, -0.121, 2.03, 0.223, 1.42, 0.097)
  box(base, honey, 0, 0.846, -0.781, 0.299, 1.65, 0.192, 0.071)
  const hoop = group(base, 0, 1.753, 0)
  const tube = mesh(
    hoop,
    new T.CylinderGeometry(1.395, 1.395, 1.31, 80, 1, true),
    new T.MeshStandardMaterial({ color: 0x91d5be, side: T.DoubleSide }),
  )
  tube.rotation.x = PI / 2
  for (const j of sides) ring(hoop, mint, 0, 0, j * 0.657, 1.403, 0.083)
  for (let i = 0; i < 24; i++) {
    const spoke = group(hoop)
    spoke.rotation.z = (PI * i) / 12
    box(spoke, 0xb4e4c9, 0, 1.375, 0, 0.069, 0.046, 1.255, 0.019)
    if (i % 3 === 0) box(spoke, mint, 0, 0.744, -0.65, 0.119, 1.34, 0.11, 0.054)
  }
  ball(hoop, honey, 0, 0, -0.619, 0.283, 0.283, 0.186)
  ball(hoop, 0xffcf78, 0, 0, -0.463, 0.138, 0.138, 0.064)
  batch(hoop)
  return { base, hoop }
}
function treats(p) {
  const bowl = group(p, 2.123, 0, 1.093)
  shadow(bowl, 0, 0.014, 0, 1.997, 1.429)
  cyl(bowl, 0xffac36, 0, 0.199, 0, 0.552, 0.36, 0.422)
  ring(bowl, 0xffc457, 0, 0.378, 0, 0.519, 0.068).rotation.x = PI / 2
  cyl(bowl, 0xc2833d, 0, 0.377, 0, 0.473, 0.021)
  for (let i = 0; i < 14; i++) {
    const t = i * 2.4,
      r = Math.sqrt(i / 14) * 0.385
    const pip = seed(bowl, Math.cos(t) * r, 0.576 - r * 0.33, Math.sin(t) * r, 0.77)
    pip.rotation.set(Math.random() * 1.471, i, i * 0.491)
  }
  const daisy = flower(bowl, -0.144, 0.214, 0.485, 0.137)
  daisy.rotation.y = -0.289
  return bowl
}
export function room(world) {
  const floor = mesh(
    world,
    new T.PlaneGeometry(32, 17),
    new T.MeshStandardMaterial({ map: timber() }),
    0,
    -0.035,
    3.52,
  )
  floor.rotation.x = -PI / 2
  floor.castShadow = false
  const cloth = texture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#fff1cd'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = '#ff996c45'
      ctx.fillRect(0, i * 64, w, 32)
      ctx.fillRect(i * 64, 0, 32, h)
    }
    ctx.strokeStyle = '#fff8e6'
    ctx.lineWidth = 5
    ctx.setLineDash([14, 9])
    ctx.beginPath()
    ctx.arc(512, 512, 491, 0, PI * 2)
    ctx.stroke()
  })
  const rug = cyl(world, 0xf39b60, 0, -0.016, 0.207, 3.145, 0.039)
  rug.scale.set(Math.SQRT2, 1, 0.866 * Math.SQRT2)
  const top = mesh(
    world,
    new T.CircleGeometry(3.123, 100),
    new T.MeshStandardMaterial({ map: cloth }),
    0,
    0.005,
    0.207,
  )
  top.rotation.x = -PI / 2
  top.scale.set(Math.SQRT2, 0.866 * Math.SQRT2, 1)
  top.castShadow = false
  const fixed = group(world)
  const home = cottage(fixed),
    ride = wheel(world),
    bowl = treats(world)
  const pantry = []
  function pickup(root, id, y = 0) {
    root.name = 'pickup-' + id
    const center = group(root, 0, y, 0)
    pantry.push({ root, id, center })
  }
  pickup(bowl, 'feed', 0.5)
  for (const [id, x, z, size] of [
    ['carrot', 3.32, 1.27, 1.94],
    ['cabbage', 2.49, 2.48, 1.85],
    ['water', 3.71, 0.06, 2.24],
  ]) {
    const spot = group(world, x, 0, z)
    shadow(spot, 0, 0.014, 0, 1.49, 1.19)
    const item = portion(spot, id)
    item.position.y = id === 'carrot' ? 0.26 : 0.4
    item.scale.setScalar(size)
    if (id === 'carrot') item.rotation.set(0.53, 0.46, -1.42)
    if (id === 'water') item.rotation.x = 0.15
    pickup(spot, id, item.position.y)
  }
  for (const [x, z] of [
    [1.352, 1.45],
    [1.16, 1.712],
    [-1.623, 1.18],
    [-2.153, 1.649],
    [2.946, 0.267],
    [-1.29, -1.912],
  ]) {
    const loose = seed(world, x, 0.09, z, 0.93)
    loose.rotation.set(PI / 2, 0, Math.random() * 6)
    pickup(loose, 'feed')
    shadow(fixed, x, 0.015, z, 0.38, 0.337)
  }
  for (let i = 0; i < 60; i++) {
    let x = 2.2 + Math.random() * 3.7,
      z = Math.random() * 1.35 - 0.97
    const chip = box(
      fixed,
      i % 2 ? 0xffd690 : 0xffe6b2,
      x,
      0.045,
      z,
      0.092 + Math.random() * 0.156,
      0.077,
      0.158,
      0.032,
    )
    chip.rotation.set(Math.random() * 0.857, Math.random() * 6, 0)
  }
  batch(home)
  batch(bowl)
  batch(fixed)
  return { floor, rug, ride, home, bowl, fixed, pantry }
}
