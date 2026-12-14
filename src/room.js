import { platform } from './platform'
import { garden, soilBath } from './garden'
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
  home.rotation.y = -0.46
  home.name = 'cottage'
  const oak = 0xffc282,
    wood = 0xe49a57,
    red = 0xe76739
  shadow(home, 0, 0.017, 0, 5, 3.67)
  // 前墙轮廓绕过拱门，门洞和屋内没有实体填充。
  box(home, wood, 0, 0.058, 0, 2.64, 0.116, 2.24, 0.05)
  box(home, 0xc7814a, 0, 1.1, -1.05, 2.64, 2.2, 0.14, 0.05)
  for (const j of sides) box(home, oak, j * 1.25, 1.1, 0, 0.14, 2.2, 2.16, 0.053)
  const front = new T.Shape()
  front.moveTo(-1.32, 0)
  front.lineTo(-1.32, 2.21)
  front.lineTo(1.32, 2.21)
  front.lineTo(1.32, 0)
  front.lineTo(1.06, 0)
  front.lineTo(1.06, 1.02)
  front.absarc(0, 1.02, 1.06, 0, PI, false)
  front.lineTo(-1.06, 0)
  front.closePath()
  mesh(
    home,
    new T.ExtrudeGeometry(front, {
      depth: 0.14,
      bevelSize: 0.012,
      bevelThickness: 0.015,
      curveSegments: 32,
    }),
    oak,
    0,
    0,
    0.97,
  )
  const gable = new T.Shape()
  gable.moveTo(-1.25, 0)
  gable.lineTo(0, 1)
  gable.lineTo(1.25, 0)
  mesh(
    home,
    new T.ExtrudeGeometry(gable, { depth: 2.12, bevelSize: 0.025, bevelThickness: 0.025 }),
    oak,
    0,
    2.19,
    -1.06,
  )
  for (const j of sides) {
    box(home, wood, 1.073 * j, 0.51, 1.135, 0.117, 1.02, 0.12, 0.05)
    const roof = group(home, j * 0.702, 2.706, 0)
    roof.rotation.z = -j * 0.651
    box(roof, 0xae4d2d, 0, -0.054, 0, 1.934, 0.203, 2.405, 0.1)
    for (let i = -3; i <= 3; i++) {
      box(roof, i % 2 ? red : 0xee7645, 0, 0.059, i * 0.354, 1.997, 0.274, 0.398, 0.134)
    }
  }
  mesh(home, new T.TorusGeometry(1.073, 0.06, 16, 64, PI), wood, 0, 1.02, 1.135)
  box(home, red, 0, 3.256, 0, 0.357, 0.241, 2.506, 0.11)
  box(home, 0xd56537, 0.748, 3.053, -0.37, 0.379, 0.804, 0.42, 0.065)
  box(home, red, 0.748, 3.445, -0.37, 0.511, 0.159, 0.553, 0.052)
  flower(home, 0, 2.416, 1.165, 0.302)
  const bed = group(home)
  bed.name = 'cotton'
  ball(bed, 0xffeed7, 0, 0.17, 0.04, 1.16, 0.16, 1.01)
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4,
      r = Math.sqrt((i + 1) / 40)
    const tuft = ball(
      bed,
      [0xfff9ea, 0xfff5df, 0xffebcf][i % 3],
      0.94 * r * Math.cos(a),
      0.212 + 0.08 * r + 0.019 * Math.sin(i * 4),
      0.1 + 0.8 * r * Math.sin(a),
      0.215 + 0.055 * Math.sin(i),
      0.112 + 0.064 * r,
      0.204,
    )
    tuft.rotation.y = a
  }
  batch(bed)
  return home
}
export const track = { x: 1.02, z: -3.18 }
function wheel(p) {
  const base = group(p, track.x, 0, track.z)
  base.name = 'running-wheel'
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
  const seeds = group(bowl)
  seeds.name = 'bowl-contents'
  for (let i = 0; i < 14; i++) {
    const t = i * 2.4,
      r = Math.sqrt(i / 14) * 0.385
    const pip = seed(seeds, Math.cos(t) * r, 0.576 - r * 0.33, Math.sin(t) * r, 0.77)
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
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = '#ff996c45'
      const period = w / 22
      ctx.fillRect(0, i * period, w, period / 2)
      ctx.fillRect(i * period, 0, period / 2, h)
    }
    ctx.strokeStyle = '#fff8e6'
    ctx.lineWidth = 5
    ctx.setLineDash([14, 9])
    ctx.beginPath()
    ctx.arc(512, 512, 491, 0, PI * 2)
    ctx.stroke()
  })
  const { centerZ, radiusX, radiusZ, topInset } = platform
  const rug = cyl(world, 0xf39b60, 0, -0.016, centerZ, 1, 0.039)
  rug.name = 'platform'
  rug.scale.set(radiusX, 1, radiusZ)
  const top = mesh(
    world,
    new T.CircleGeometry(1, 128),
    new T.MeshStandardMaterial({ map: cloth }),
    0,
    0.005,
    centerZ,
  )
  top.name = 'plaid'
  top.rotation.x = -PI / 2
  top.scale.set(radiusX * topInset, radiusZ * topInset, 1)
  top.castShadow = false
  const fixed = group(world)
  const home = cottage(world),
    ride = wheel(world),
    bowl = treats(world)
  bowl.name = 'pickup-feed'
  const pantry = []
  function pickup(root, id, y = 0) {
    root.name = id === 'feed' ? 'seed-' + pantry.length : 'pickup-' + id
    const center = group(root, 0, y, 0)
    pantry.push({ root, id, center, until: 0 })
  }
  const seeds = bowl.getObjectByName('bowl-contents')
  for (const pip of seeds.children) pickup(pip, 'feed')
  group(bowl, 0, 0.5, 0)
  for (const [id, x, z, size] of [
    ['carrot', 3.32, 1.27, 1.94],
    ['cabbage', 2.49, 2.48, 1.85],
    ['water', -3.49, 1.34, 2.12],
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
    [-0.82, 1.61],
    [-0.51, 2.04],
    [2.946, 0.267],
    [-1.29, -1.912],
  ]) {
    const loose = seed(world, x, 0.09, z, 0.93)
    loose.rotation.set(PI / 2, 0, Math.random() * 6)
    pickup(loose, 'feed')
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
  // 不跨睡屋合批，保持内部和可点击外墙的父级关系。

  batch(fixed)
  const soil = soilBath(world, batch),
    flowers = garden(world, batch)
  return { soil, flowers, world, floor, rug, ride, home, bowl, fixed, pantry }
}
