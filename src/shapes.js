import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export const PI = Math.PI,
  sides = [-1, 1],
  v = (...args) => new T.Vector3(...args)
export function add(p, o, x = 0, y = 0, z = 0) {
  p.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p, ...a) => add(p, new T.Group(), ...a)
const mats = new Map()
export function mat(c) {
  if (c.isMaterial) return c
  if (!mats.has(c)) mats.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.83 }))
  return mats.get(c)
}
export function mesh(p, geo, c, ...a) {
  const m = add(p, new T.Mesh(geo, mat(c)), ...a)
  m.castShadow = m.receiveShadow = true
  return m
}
const spheres = [new T.SphereGeometry(1, 16, 12), new T.SphereGeometry(1, 40, 28)]
export function ball(p, c, x, y, z, w, h = w, d = w) {
  let m = mesh(p, spheres[+(Math.max(w, h, d) > 0.24)], c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function box(p, c, x, y, z, w, h, d, r = 0.04) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z)
}
export function cyl(p, c, x, y, z, r, h, r2 = r) {
  return mesh(p, new T.CylinderGeometry(r, r2, h, 64), c, x, y, z)
}
export function ring(p, c, x, y, z, r, d) {
  return mesh(p, new T.TorusGeometry(r, d, 12, 72), c, x, y, z)
}
export function line(p, c, d, ...points) {
  const path = new T.CatmullRomCurve3(points.map((a) => v(...a)))
  return mesh(p, new T.TubeGeometry(path, Math.max(8, points.length * 3), d, 8, false), c)
}
export function texture(w, h, draw) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d'), w, h)
  const map = new T.CanvasTexture(el)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
const shade = texture(128, 128, (ctx) => {
  let g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.48, '#ffffff88')
  g.addColorStop(1, '#ffffff00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
})
export function shadow(p, x, y, z, w, d, opacity = 0.44) {
  const o = add(
    p,
    new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: shade,
        color: 0x853712,
        depthWrite: false,
        transparent: true,
        opacity,
      }),
    ),
    x,
    y,
    z,
  )
  o.rotation.x = -PI / 2
  return o
}
export function flower(p, x, y, z, size, petal = 0xfff7d8) {
  const g = group(p, x, y, z)
  g.scale.setScalar(size)
  for (let i = 0; i < 8; i++) {
    const t = (i * PI) / 4
    ball(g, petal, Math.sin(t) * 0.62, Math.cos(t) * 0.62, 0, 0.225, 0.42, 0.175).rotation.z = -t
  }
  ball(g, 0xffb331, 0, 0, 0.14, 0.41, 0.41, 0.22)
  return g
}
// 用壳面的经线画条纹，窄端随曲面一起收束，指甲贴近时没有悬在空中的装饰线。
const seedMap = texture(512, 256, (c, w, h) => {
  c.fillStyle = '#543631'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 2; i++) {
    const mid = (i + 0.5) * w * 0.5
    for (const j of sides) {
      for (const [at, span, color] of [
        [43, 13, '#986143'],
        [43, 8, '#e8c592'],
        [9, 2, '#9f6946'],
        [78, 5, '#b57e53'],
      ]) {
        c.fillStyle = color
        c.fillRect(mid + at * j - span / 2, 0, span, h)
      }
    }
  }
  for (let i = 0; i < 320; i++) {
    c.fillStyle = i % 2 ? '#ffe2ad12' : '#260b081c'
    c.fillRect((i * 137) % w, ((i * 37) % h) - 90, 0.8, 130)
  }
})
const seedMat = new T.MeshStandardMaterial({ map: seedMap, roughness: 0.49 })
const shell = new T.SphereGeometry(1, 32, 24)
const points = shell.attributes.position
for (let i = 0; i < points.count; i++)
  points.setX(i, points.getX(i) * (0.95 - points.getY(i) * 0.26))
shell.computeVertexNormals()
export function seed(p, x = 0, y = 0, z = 0, s = 1) {
  const root = group(p, x, y, z)
  root.scale.setScalar(s)
  const m = mesh(root, shell, seedMat)
  m.name = 'seed-shell'
  m.scale.set(0.119, 0.214, 0.078)
  return root
}
export const glow = new T.MeshBasicMaterial({ color: 0xffffff })
export function blush(p, x, y, z, w, h) {
  const o = add(
    p,
    new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: shade,
        color: 0xff7269,
        transparent: true,
        opacity: 0.63,
        depthWrite: false,
      }),
    ),
    x,
    y,
    z,
  )
  return o
}
