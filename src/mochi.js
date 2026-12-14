import * as T from 'three'
import { ball, group, mesh, texture, v, PI, glow } from './shapes'

const ivory = 0xffe7d0,
  apricot = 0xef965f
const smooth = T.MathUtils.smoothstep
const gauss = (a, b) => Math.exp(-a * a - b * b)
function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// 灰度毛流沿球面 UV 生长，底色与花斑由顶点控制。两层共用固定种子，刷新页面不换花纹。
const grain = texture(2048, 1024, (c, w, h) => {
  const rand = randomSource(5412)
  c.fillStyle = '#f4f4f4'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 202000; i++) {
    const x = rand() * w,
      y = rand() * h
    const a =
      Math.sin((x / w - 0.25) * PI * 2) * 1.13 +
      0.17 * Math.sin(y * 0.023 + x * 0.024) +
      0.36 * (rand() - 0.5)
    const len = 7 + rand() * 17,
      dx = Math.sin(a) * len,
      dy = Math.cos(a) * len
    c.strokeStyle = rand() < 0.46 ? 'rgba(99,65,42,0.14)' : 'rgba(255,255,255,0.74)'
    c.lineWidth = 0.41 + rand() * 0.68
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + dx * 0.31, y + dy * 0.68, x + dx, y + dy)
    c.stroke()
  }
})
grain.wrapS = T.RepeatWrapping
const baseMat = new T.MeshStandardMaterial({
  map: grain,
  vertexColors: true,
  roughness: 0.93,
  emissive: 0xffc48f,
  emissiveIntensity: 0.12,
})
const guardMat = new T.MeshLambertMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.54,
  depthWrite: false,
  emissive: 0xffc699,
  emissiveIntensity: 0.109,
})
const pale = new T.Color(ivory),
  gold = new T.Color(apricot),
  peach = new T.Color(0xff9684)
function patch(part, x, y, z) {
  const ax = Math.abs(x)
  const fringe = 0.023 * Math.sin(x * 19 + y * 13 + z * 7) + 0.014 * Math.sin(x * 47 - y * 35)
  if (part === 'head') {
    // 耳帽向外眼角延展，脸中央留出从额顶到鼻尖的奶白斑。
    const blaze = 0.221 + 0.049 * y + 0.038 * Math.exp(-((y - 0.63) ** 2) * 24)
    const edge = Math.min(ax - blaze, y - 0.116 - 0.07 * Math.cos(5 * x) - 0.072 * ax)
    const cap = smooth(edge + fringe, -0.098, 0.1)
    return cap * (0.744 + 0.083 * z)
  }
  if (part === 'body') return smooth(-z - 0.52 - 0.42 * (y - 0.25) ** 2 + fringe, -0.1, 0.12)
  return 0
}
// 头部用相连的椭球隐式曲面塑形。沿同一条射线采样空囊、满囊，
// 眼窝、鼻尖和头顶不跟着变宽。只在生成网格时求交，动画在 GPU 上插值。
function union(a, b, k) {
  const t = Math.max(0, k - Math.abs(a - b))
  return Math.min(a, b) - (t * t) / (4 * k)
}
function field(x, y, z, full) {
  const a = Math.abs(x)
  const cap = ((x * x) / 0.362 + (y - 0.074) ** 2 / 0.319 + (z * z) / 0.298 - 1) * 0.274
  const jaw = ((x * x) / 0.197 + (y + 0.13) ** 2 / 0.103 + (z - 0.132) ** 2 / 0.2 - 1) * 0.185
  const muzzle =
    ((a - 0.079) ** 2 / 0.009 + (y + 0.021) ** 2 / 0.0065 + (z - 0.572) ** 2 / 0.009 - 1) * 0.052
  const pouch = full
    ? ((a - 0.55) ** 2 / 0.244 + (y + 0.287) ** 2 / 0.25 + (z - 0.141) ** 2 / 0.345 - 1) * 0.24
    : ((a - 0.309) ** 2 / 0.116 + (y + 0.156) ** 2 / 0.104 + (z - 0.092) ** 2 / 0.195 - 1) * 0.172
  const skull = union(cap, jaw, 0.118)
  return union(union(skull, pouch, 0.097), muzzle, 0.029)
}
function sculpt(x, y, z, full) {
  let lo = 0,
    hi = 1.24
  for (let k = 0; k < 16; k++) {
    const d = (lo + hi) / 2
    if (field(d * x, d * y, d * z, full) < 0) lo = d
    else hi = d
  }
  const p = v(x * lo, y * lo, z * lo)
  const { x: a, y: b, z: c } = p,
    e = 0.001
  const normal = v(
    field(a + e, b, c, full) - field(a - e, b, c, full),
    field(a, b + e, c, full) - field(a, b - e, c, full),
    field(a, b, c + e, full) - field(a, b, c - e, full),
  ).normalize()
  return { p, normal }
}
function sample(part, x, y, z) {
  if (part === 'head') {
    const { p, normal } = sculpt(x, y, z, false)
    const full = sculpt(x, y, z, true)
    return {
      p,
      normal,
      delta: full.p.sub(p),
      bend: full.normal.sub(normal),
      side: smooth(x, -0.16, 0.16),
    }
  }
  const belly = part === 'body'
  const p = v(x * (1 - 0.13 * y), y, z * (1 - 0.09 * y))
  if (belly) {
    p.y = y < 0 ? y * (1.42 - 0.42 * y * y) : y
    p.x *= 1 + 0.077 * gauss((y + 0.62) / 0.315, 0)
    p.z *= 1 + 0.06 * gauss((y + 0.62) / 0.315, 0)
  }
  return { p, normal: v(x, y * (belly && y < 0 ? 1.22 : 1), z).normalize() }
}
export function coat(parent, part, x, y, z, w, h, d) {
  const face = part === 'head',
    small = part !== 'body' && !face,
    rand = randomSource(face ? 291 : 961)
  const geo = new T.SphereGeometry(1, face ? 144 : small ? 28 : 80, face ? 108 : small ? 20 : 56)
  const pos = geo.attributes.position,
    colors = []
  const creamTint = new T.Color()
  function tint(a, b, c) {
    creamTint.copy(pale).lerp(gold, patch(part, a, b, c))
    if (face && c > 0) {
      creamTint.lerp(peach, 0.56 * gauss((Math.abs(a) - 0.664) / 0.232, (b + 0.107) / 0.134))
      creamTint.multiplyScalar(1 - 0.47 * gauss((Math.abs(a) - 0.526) / 0.187, (b - 0.322) / 0.207))
    }
    if (face)
      creamTint.multiplyScalar(1 - 0.258 * smooth(b, 0.21, 0.98) - 0.15 * smooth(-b, 0.28, 0.9))
    if (part === 'body')
      creamTint.multiplyScalar(
        1 - 0.435 * gauss((b - 0.35) / 0.42, 0) - 0.25 * smooth(-b, 0.65, 0.99),
      )
    if (part === 'arm') creamTint.lerp(peach, 0.265 * smooth(b, 0.48, 0.99))
    return creamTint
  }
  // 底层与每一缕毛均使用同一套位移和法线增量，避免鼓起以后阴影留在原位。
  function morphData() {
    const points = [[], []],
      directions = [[], []]
    return {
      append({ side, delta, bend }, n) {
        for (let i = 0; i < 2; i++) {
          const k = i ? side : 1 - side
          for (let j = 0; j < n; j++) {
            points[i].push(delta.x * k, delta.y * k, delta.z * k)
            directions[i].push(bend.x * k, bend.y * k, bend.z * k)
          }
        }
      },
      apply(g) {
        g.morphTargetsRelative = true
        g.morphAttributes.position = points.map((a) => new T.Float32BufferAttribute(a, 3))
        g.morphAttributes.normal = directions.map((a) => new T.Float32BufferAttribute(a, 3))
      },
    }
  }
  const skin = morphData(),
    fibers = morphData()
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      b = pos.getY(i),
      c = pos.getZ(i)
    const s = sample(part, a, b, c)
    pos.setXYZ(i, s.p.x, s.p.y, s.p.z)
    geo.attributes.normal.setXYZ(i, s.normal.x, s.normal.y, s.normal.z)
    colors.push(...tint(a, b, c).toArray())
    if (face) skin.append(s, 1)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (face) skin.apply(geo)
  const base = mesh(parent, geo, baseMat, x, y, z)
  base.name = 'mochi-' + part
  base.scale.set(w, h, d)
  const detail = new T.BufferGeometry(),
    verts = [],
    tones = [],
    normals = []
  const count = face ? 31700 : small ? 1600 : 13200
  for (let i = 0; i < count; i++) {
    const b = rand() * 2 - 1,
      t = rand() * 2 * PI,
      r = Math.sqrt(1 - b * b),
      a = r * Math.cos(t),
      c = r * Math.sin(t)
    const s = sample(part, a, b, c)
    const { normal: n, p } = s
    const cheek = face ? gauss((b + 0.24) * 2.4, 0) : 0
    const length = (0.034 + 0.064 * rand()) * (small ? 2.45 : face ? 0.8 + cheek * 0.45 : 1.2)
    const short = face && c > 0.63 && b < 0.52 && b > -0.37 ? 0.245 : 1
    const trail = v(
      a * (face ? 1.32 : 0.43) + 0.34 * (rand() - 0.5),
      -0.95 + 0.69 * cheek + 0.21 * Math.sin(17 * a),
      -0.76 + 0.29 * (rand() - 0.5),
    )
    trail.addScaledVector(n, -trail.dot(n)).normalize()
    const side = v()
      .crossVectors(n, trail)
      .normalize()
      .multiplyScalar(0.0027 + 0.0036 * rand())
    const tip = p
      .clone()
      .addScaledVector(trail, length * short)
      .addScaledVector(n, length * short * (0.25 + rand() * 0.44))
    const color = tint(a, b, c).multiplyScalar(0.79 + rand() * 0.43)
    const basePoint = p.clone().addScaledVector(n, -0.002)
    verts.push(
      ...basePoint.clone().add(side).toArray(),
      ...basePoint.sub(side).toArray(),
      ...tip.toArray(),
    )
    for (let j = 0; j < 3; j++) {
      normals.push(...n.toArray())
      const f = j === 2 ? 1.27 : 0.97
      tones.push(color.r * f, color.g * f, color.b * f)
    }
    if (face) fibers.append(s, 3)
  }
  detail.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  detail.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  detail.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  if (face) fibers.apply(detail)
  const fluff = mesh(base, detail, guardMat)
  fluff.castShadow = false
  fluff.raycast = () => {}
  if (face)
    base.swell = (i, value) => {
      base.morphTargetInfluences[i] = fluff.morphTargetInfluences[i] = value
    }
  return base
}

// 从耳背绕过薄绒耳缘，向内弯进粉色耳窝，避免同心圆片的硬边。
export function earShell(parent, j) {
  const ear = group(parent, j * 0.421, 0.45, -0.041)
  ear.name = 'ear'
  const rings = [
    [0, -0.125, 0xffd1a3],
    [0.16, -0.094, 0xffca91],
    [0.226, -0.038, 0xf8b275],
    [0.24, 0.018, 0xffd4ab],
    [0.222, 0.064, 0xffc399],
    [0.191, 0.085, 0xffae99],
    [0.169, 0.075, 0xffa288],
    [0.143, 0.045, 0xffa497],
    [0.092, 0.009, 0xffb798],
    [0, -0.012, 0xffb79a],
  ]
  const coords = [],
    colors = [],
    faces = [],
    N = 48
  rings.forEach(([r, z, tint], l) => {
    for (let i = 0; i < N; i++) {
      const a = (2 * PI * i) / N,
        co = Math.cos(a),
        si = Math.sin(a)
      coords.push(co * r * (1 + si * 0.09), si * r * 1.045, z + 0.041 * co * r)
      colors.push(...new T.Color(tint).toArray())
      if (l) {
        const u = (l - 1) * N + i,
          w = (l - 1) * N + ((i + 1) % N)
        faces.push(u, w, u + N, w, w + N, u + N)
      }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  mesh(
    ear,
    g,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.8,
    }),
  )
  // 耳廓上的短绒沿外缘向上梳，内侧留出透粉的耳窝。
  const rand = randomSource(248),
    edge = new T.BufferGeometry(),
    verts = [],
    tints = []
  for (let i = 0; i < 1800; i++) {
    const angle = rand() * 2 * PI,
      co = Math.cos(angle),
      si = Math.sin(angle),
      r = 0.085 + 0.157 * rand()
    const h =
      r < 0.14
        ? 0.008 + (r - 0.085) * 0.78
        : r < 0.194
          ? 0.051 + (r - 0.14) * 0.685
          : 0.087 - (r - 0.194) * 0.52
    const x = r * co * (1 + si * 0.09),
      y = r * si * 1.045
    const dx = 0.003 * si,
      dy = -0.003 * co,
      len = 0.012 + 0.027 * rand()
    verts.push(
      x - dx,
      y - dy,
      h,
      x + dx,
      y + dy,
      h,
      x + len * (co - j * 0.65),
      y + len * (si + 0.44),
      h + 0.013,
    )
    const c = new T.Color(r > 0.187 ? 0xffe6cd : 0xffbdaf)
    tints.push(...c.toArray(), ...c.toArray(), 1, 0.88, 0.69)
  }
  edge.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  edge.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  const velvet = mesh(
    ear,
    edge,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  )
  velvet.castShadow = false
  ear.scale.setScalar(0.829)
  ear.rotation.y = j * 0.245
  return ear
}
const iris = texture(256, 256, (ctx) => {
  const g = ctx.createRadialGradient(128, 106, 34, 128, 127, 116)
  for (const [p, c] of [
    [0, '#1e1015'],
    [0.29, '#28130b'],
    [0.52, '#723115'],
    [0.77, '#b0511c'],
    [1, '#27131c'],
  ])
    g.addColorStop(p, c)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const rand = randomSource(87)
  for (let i = 0; i < 280; i++) {
    const a = rand() * 2 * PI,
      r = 76 + rand() * 43
    ctx.strokeStyle = 'rgba(255,180,96,0.15)'
    ctx.beginPath()
    ctx.moveTo(128 + r * Math.sin(a), 128 + r * Math.cos(a))
    ctx.lineTo(128 + 124 * Math.sin(a), 128 + 124 * Math.cos(a))
    ctx.stroke()
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 256)
  shade.addColorStop(0, 'rgba(23,10,17,0.86)')
  shade.addColorStop(1, 'rgba(23,10,17,0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 256, 256)
  const light = ctx.createRadialGradient(124, 73, 6, 124, 73, 71)
  light.addColorStop(0, 'rgba(255,225,216,.39)')
  light.addColorStop(1, 'rgba(255,233,220,0)')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 256, 256)
})
const irisMat = new T.MeshBasicMaterial({ map: iris })
const glass = new T.MeshStandardMaterial({ color: 0x45251c, roughness: 0.22 })
export function brightEye(parent, j) {
  const eye = group(parent, j * 0.289, 0.172, 0.45)
  eye.name = 'eye'
  eye.rotation.y = j * 0.443
  eye.rotation.z = j * 0.196
  eye.scale.set(0.704, 0.66, 0.644)
  ball(eye, glass, 0, 0, 0, 0.151, 0.17, 0.095)
  const lens = new T.SphereGeometry(1, 48, 24, 0, PI * 2, 0, PI * 0.37)
  const uv = lens.attributes.uv,
    p = lens.attributes.position
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 0.54, 0.5 - p.getZ(i) * 0.54)
  const front = mesh(eye, lens, irisMat)
  front.rotation.x = PI / 2
  front.scale.set(0.148, 0.102, 0.168)
  front.castShadow = false
  ball(eye, glow, -j * 0.026, 0.056, 0.097, 0.032, 0.036, 0.012)
  ball(eye, glow, j * 0.035, 0.033, 0.098, 0.007)
  return eye
}

export function cowlick(head) {
  const root = group(head, 0, 0.594, 0.059)
  const rand = randomSource(920),
    points = [],
    colors = [],
    faces = []
  for (let i = 0; i < 138; i++) {
    const j = (i % 3) - 1,
      t = rand(),
      x = j * 0.034 + 0.105 * (rand() - 0.5),
      z = 0.12 * (rand() - 0.5)
    const curve = new T.QuadraticBezierCurve3(
      v(x, 0, z),
      v(x - j * 0.067, 0.198 + 0.053 * t, z),
      v(j * 0.126 + t * 0.091, 0.109 + 0.072 * t - 0.036 * Math.abs(j), z - 0.052 * t),
    )
    const c = new T.Color(i % 3 === 0 ? 0xffebd4 : 0xfff8ed)
    const start = points.length / 3
    for (let k = 0; k <= 7; k++) {
      const p = curve.getPoint(k / 7),
        width = 0.0045 * (1 - k / 7)
      points.push(p.x - width, p.y, p.z, p.x + width, p.y, p.z)
      colors.push(...c.toArray(), ...c.toArray())
      if (k > 0) {
        const n = start + 2 * k
        faces.push(n - 2, n - 1, n, n, n - 1, n + 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(faces)
  const tuft = mesh(
    root,
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  )
  tuft.castShadow = false
  return root
}
