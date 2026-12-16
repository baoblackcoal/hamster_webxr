import { navigation } from './navigation'
import * as T from 'three'
import { box, mesh, texture, group, shadow, cyl, ball, PI, seed } from '../shapes'

const X = 5.6,
  Z = 3.5,
  H = 3.67
const obstacles = [
  [-2.28, 0.18, 0.68],
  [0, -0.4, 0.59],
  [2.13, 0.22, 0.61],
]
const edge = new T.MeshBasicMaterial({ color: 0x258e86 })
const glass = new T.MeshPhongMaterial({
  color: 0xfffafa,
  specular: 0xffffff,
  shininess: 85,
  transparent: true,
  opacity: 0.135,
  depthWrite: false,
  side: T.DoubleSide,
})
const glint = new T.MeshBasicMaterial({
  color: 0xfff8ec,
  transparent: true,
  opacity: 0.68,
  depthWrite: false,
})
const amber = new T.MeshStandardMaterial({ color: 0xfbb378, metalness: 0.25, roughness: 0.25 })

function parquet() {
  return texture(2048, 1280, (c, w, h) => {
    let seed = 55
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let j = 0; j < 10; j++) {
      const y = j * 128
      c.fillStyle = ['#e9b581', '#f1bc88', '#eab687', '#eeb885'][j % 4]
      c.fillRect(0, y, w, 128)
      for (let i = 0; i < 395; i++) {
        const x = rand() * w,
          v = y + rand() * 128,
          l = rand() * 540
        c.strokeStyle = rand() > 0.45 ? '#ffe6be30' : '#98552310'
        c.lineWidth = rand() * 2
        c.beginPath()
        c.moveTo(x, v)
        c.bezierCurveTo(x + l * 0.4, v - 5, x + l * 0.7, v + 6, x + l, v)
        c.stroke()
      }
      c.fillStyle = '#99512347'
      c.fillRect(0, y, w, 2)
      c.fillStyle = '#ffeac57a'
      c.fillRect(0, y + 2, w, 2)
      for (let x = 100 + rand() * 900; x < w; x += 1050) {
        c.fillStyle = '#ab653548'
        c.fillRect(x, y, 2, 128)
      }
    }
    const shine = c.createLinearGradient(0, 0, w, -h)
    for (const p of [0, 0.02, 0.09, 0.16, 0.19, 0.23, 0.29, 0.35, 0.39, 0.5, 0.59, 0.72, 1]) {
      shine.addColorStop(p, [0.02, 0.16, 0.23, 0.35, 0.5].includes(p) ? '#fff5d595' : '#fff3d400')
    }
    c.fillStyle = shine
    c.fillRect(0, 0, w, h)
  })
}

function decals(length, side) {
  return texture(Math.round(length * 135), Math.round(H * 135), (ctx, w, h) => {
    function ellipse(x, y, a, b, rot, color) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x, y, a, b, rot, 0, PI * 2)
      ctx.fill()
    }
    function motif(x, y, s, type) {
      ctx.save()
      ctx.translate(x * w, y * h)
      ctx.scale(s, s)
      if (type === 'paw') {
        ctx.rotate(-0.34)
        ellipse(0, 13, 23, 17, 0, '#c47932')
        for (const a of [-1.08, -0.36, 0.36, 1.08])
          ellipse(32 * Math.sin(a), 7 - 38 * Math.cos(a), 7, 11, a, '#c47932')
      } else {
        if (type !== 'small') {
          ctx.strokeStyle = '#819950'
          ctx.lineWidth = 6
          ctx.beginPath()
          ctx.moveTo(-10, 139)
          ctx.quadraticCurveTo(0, 65, 0, 30)
          ctx.stroke()
          ellipse(18, 95, 14, 34, 0.73, '#a6b664')
          ellipse(-22, 76, 13, 31, -0.61, '#849d59')
        }
        if (type === 'tulip') {
          for (const i of [-1, 0, 1]) ellipse(i * 21, 0, 21, 54, 0.39 * i, '#ff8769')
        } else {
          for (let i = 0; i < 7; i++) {
            const a = (2 * PI * i) / 7
            ellipse(38 * Math.sin(a), -38 * Math.cos(a), 17, 29, a, '#fff8de')
          }
          ellipse(0, 0, 22, 22, 0, '#ffae38')
        }
      }
      ctx.restore()
    }
    if (side < 2) {
      motif(0.17, 0.45, 1.03, side ? 'tulip' : 'daisy')
      motif(0.35, 0.57, 0.48, 'small')
      motif(0.69, 0.41, 0.74, 'paw')
      motif(0.82, 0.59, 0.62, 'paw')
      motif(0.9, 0.35, 0.53, 'small')
    } else {
      motif(0.09, 0.4, 0.72, 'small')
      motif(0.19, 0.62, 0.72, 'paw')
      motif(0.78, 0.48, 0.88, 'small')
      motif(0.92, 0.4, 0.79, side === 2 ? 'tulip' : 'daisy')
    }
  })
}

export function habitat(scene) {
  const floor = box(scene, 0xe7a974, 0, -0.126, 0, X * 2 + 0.19, 0.24, Z * 2 + 0.19, 0.11)
  floor.receiveShadow = true
  const wood = mesh(
    scene,
    new T.PlaneGeometry(X * 2, Z * 2),
    new T.MeshStandardMaterial({ map: parquet(), roughness: 0.77 }),
  )
  wood.rotation.x = -PI / 2
  wood.castShadow = false
  const backdrop = texture(1024, 640, (c, w, h) => {
    const bg = c.createRadialGradient(320, 110, 20, 520, 300, 740)
    bg.addColorStop(0, '#fff1d5')
    bg.addColorStop(0.5, '#f7d0aa')
    bg.addColorStop(1, '#dc9662')
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.filter = 'blur(14px)'
    c.fillStyle = '#fff7dc66'
    for (const x of [-570, -280, 18, 108, 440]) {
      c.beginPath()
      c.moveTo(x, -20)
      c.lineTo(x + 65, -20)
      c.lineTo(x + 780, 680)
      c.lineTo(x + 600, 680)
      c.fill()
    }
  })
  scene.background = backdrop
  shadow(scene, 0, -0.248, 0, 18, 12, 0.42)
  for (const [i, [x, z, yaw, length]] of [
    [-X, 0, PI / 2, 2 * Z],
    [X, 0, -PI / 2, 2 * Z],
    [0, -Z, 0, 2 * X],
    [0, Z, PI, 2 * X],
  ].entries()) {
    const wall = group(scene, x, 0, z)
    wall.rotation.y = yaw
    const panel = box(wall, glass.clone(), 0, H / 2, 0, length, H, 0.052, 0.025)
    panel.castShadow = false
    panel.onBeforeRender = (_, __, cam) => {
      panel.material.opacity = wall.worldToLocal(cam.position.clone()).z < 0 ? 0.034 : 0.135
    }
    const film = mesh(
      wall,
      new T.PlaneGeometry(length, H),
      new T.MeshBasicMaterial({
        map: decals(length, i),
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    film.position.set(0, H / 2, 0.03)
    film.castShadow = false
    // 靠观察者的那面保持透亮，眼内仍可以看到内侧印花。
    film.onBeforeRender = (_, __, cam) => {
      film.material.opacity =
        cam.name === 'eye-view' || wall.worldToLocal(cam.position.clone()).z > 0 ? 0.92 : 0.14
    }
    for (const [height, material, d] of [
      [H, glass, 0.12],
      [H + 0.041, glint, 0.021],
      [H - 0.049, glint, 0.014],
      [0.045, amber, 0.092],
    ]) {
      box(wall, material, 0, height, 0, length, d, d, 0.006).castShadow = false
    }
    // 从屋内可见的青绿色踢脚线，为透明墙提供视觉参照。
    const band = mesh(wall, new T.PlaneGeometry(length, 0.15), edge)
    band.position.set(0, 0.082, 0.04)
    band.castShadow = false
  }
  for (const x of [-X, X])
    for (const z of [-Z, Z]) {
      cyl(scene, glass, x, H / 2, z, 0.083, H).castShadow = false
      cyl(scene, glint, x - 0.04, H / 2, z, 0.012, H).castShadow = false
      ball(scene, glint, x, H, z, 0.066).castShadow = false
    }
  const blocks = group(scene)
  blocks.name = 'obstacles'
  for (const [i, [x, z, r]] of obstacles.entries()) {
    const h = [1.03, 1.24, 0.82][i]
    shadow(blocks, x, 0.009, z, r * 3.4, r * 3.4, 0.38)
    cyl(blocks, edge, x, 0.13, z, r + 0.008, 0.25)
    cyl(blocks, [0xe88358, 0x87ba9d, 0xffbf57][i], x, h / 2 + 0.13, z, r, h - 0.24)
    cyl(blocks, 0xffd599, x, h, z, r + 0.015, 0.12)
    cyl(blocks, 0xffebbf, x, h + 0.062, z, r * 0.8, 0.016)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566
      ball(
        blocks,
        0xfffaf1,
        x + r * 0.32 * Math.sin(a),
        h + 0.074,
        z + r * 0.32 * Math.cos(a),
        0.12,
        0.018,
        0.12,
      )
    }
    ball(blocks, 0xffaa37, x, h + 0.08, z, 0.132, 0.03, 0.132)
  }
  // 运动积分后的实体约束。只有这里知道墙和路障的位置。
  function constrain(pos) {
    const x = pos.x,
      z = pos.z
    if (blocks.visible)
      for (const [bx, bz, r] of obstacles) {
        const dx = pos.x - bx,
          dz = pos.z - bz,
          d = Math.hypot(dx, dz)
        if (d < r + 0.97) {
          pos.x = bx + (d ? dx / d : 1) * (r + 0.97)
          pos.z = bz + (d ? dz / d : 0) * (r + 0.97)
        }
      }
    pos.x = T.MathUtils.clamp(pos.x, -X + 0.97, X - 0.97)
    pos.z = T.MathUtils.clamp(pos.z, -Z + 0.97, Z - 0.97)
    return Math.hypot(pos.x - x, pos.z - z) > 1e-6
  }
  // 在四面墙内留出通行空间。导航只知道围栏尺寸，瓜子坐标保留在场景内。
  const x = X - 1.4,
    z = Z - 1.34
  const corners = [
    [-x, z],
    [x, z],
    [x, -z],
    [-x, -z],
  ].map(([a, b]) => new T.Vector3(a, 0, b))
  const halo = new T.MeshBasicMaterial({ color: 0xfa6038, side: T.DoubleSide })

  const { route, sample } = navigation(corners, obstacles)
  const used = []
  const root = group(scene)
  shadow(root, 0, 0.016, 0, 0.84, 0.65, 0.65)
  const circle = mesh(root, new T.RingGeometry(0.338, 0.375, 48), halo)
  circle.rotation.x = -PI / 2
  circle.position.y = 0.022
  circle.castShadow = false
  const shell = seed(root, 0, 0.127, 0, 1.48)
  shell.rotation.x = 1.42
  root.name = 'sunflower'
  function spawn(pos, reset = false) {
    if (reset) used.length = 0
    if (used.length >= 3) return
    const p = sample(pos, used)
    used.push(p)
    root.position.copy(p)
    root.rotation.y = Math.random() * PI
    root.visible = true
    shell.scale.setScalar(1.48)
  }
  function reach(nose) {
    if (!root.visible || root.position.distanceTo(nose) > 0.43) return null
    return (grip) => {
      shell.scale.setScalar(1.48 * (1 - grip))
      if (grip >= 1) root.visible = false
    }
  }
  return {
    blocks,
    constrain,
    corners,
    spawn,
    reach,
    route,
    get available() {
      return root.visible ? 1 : 0
    },
    get spawned() {
      return used.length
    },
  }
}
