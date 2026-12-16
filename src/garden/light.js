import { ferns } from './ferns'
import * as T from 'three'
import { texture } from '../shapes'

export function twilight({ scene, world, env }) {
  for (const light of scene.children) {
    if (light.isHemisphereLight) {
      light.color.set(0xcfe5ff)
      light.groundColor.set(0xffcfad)
      light.intensity = 1.04
    }
    if (light.isDirectionalLight) {
      light.color.set(light.castShadow ? 0xffe0bd : 0xffca81)
      light.intensity = light.castShadow ? 2.39 : 1.52
      if (light.castShadow) light.position.set(-4, 6, 4)
    }
  }
  ferns(world, env.flowers)
  env.soil.root.position.set(-2.88, 0, 1.26)
  env.bowl.position.set(3.98, 0, 1.63)
  for (const p of env.pantry) {
    if (p.id === 'water') p.root.position.set(-1.68, 0, 2.53)
    if (p.id === 'carrot') p.root.position.set(3.51, 0, 2.29)
    if (p.id === 'cabbage') p.root.position.set(4.37, 0, 2.34)
  }
  env.home.position.x = 3.72
  const lamp = new T.PointLight(0xffac48, 5, 3, 1.5)
  lamp.position.set(0, 0.94, 0.72)
  env.home.add(lamp)
  env.floor.material.color.set(0x9e8a7f)
  env.rug.material.color.set(0x477a66)
  const mat = world.getObjectByName('plaid').material
  // 圆垫边缘按叶瓣起伏，保留碰撞边界。
  for (const part of [env.rug, world.getObjectByName('plaid')]) {
    const pos = part.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = part === env.rug ? pos.getZ(i) : pos.getY(i)
      const a = Math.atan2(z, x)
      const f = 0.975 + 0.024 * Math.cos(18 * a)
      pos.setX(i, x * f)
      if (part === env.rug) pos.setZ(i, z * f)
      else pos.setY(i, z * f)
    }
    pos.needsUpdate = true
  }
  mat.map.dispose()
  mat.map = texture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#748775'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 85000; i++) {
      c.fillStyle = i % 2 ? '#1e392416' : '#fff1bd1c'
      c.fillRect(Math.random() * w, Math.random() * h, 3, 1)
    }
    const shade = c.createRadialGradient(512, 520, 100, 512, 520, 530)
    shade.addColorStop(0, '#efb76512')
    shade.addColorStop(1, '#1f2a22a0')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 1024)
    c.translate(512, 512)
    c.lineWidth = 1.4
    for (let i = 0; i < 18; i++) {
      c.rotate(Math.PI / 9)
      c.strokeStyle = '#ffe5a880'
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(190, 54, 480, 0)
      for (let j = 160; j < 470; j += 55) {
        c.moveTo(j - 40, 24)
        c.quadraticCurveTo(j + 8, 12, j + 37, -j * 0.105)
        c.moveTo(j - 40, 24)
        c.quadraticCurveTo(j + 12, 44, j + 43, j * 0.2)
      }
      c.stroke()
    }
    c.setLineDash([8, 5])
    c.lineWidth = 4
    c.strokeStyle = '#e4cb91'
    c.beginPath()
    c.arc(0, 0, 498, 0, Math.PI * 2)
    c.stroke()
  })
  const glow = texture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [stop, color] of [
      [0, '#ffffff'],
      [0.12, '#fff9bd'],
      [0.2, '#ffd75599'],
      [1, '#ffc34800'],
    ])
      g.addColorStop(stop, color)
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const sparks = Array.from({ length: 32 }, (_, i) => {
    const f = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    world.add(f)
    f.scale.setScalar(0.16 + (i % 4) * 0.05)
    return f
  })
  return (t) => {
    lamp.distance = 3 * world.scale.x
    lamp.intensity = 3.7 * world.scale.x ** 1.5
    sparks.forEach((f, i) => {
      const a = i * 5.67
      f.position.set(
        (i % 2 ? -1 : 1) * (1.1 + (i % 6) * 0.76) + Math.sin(t * 0.51 + a) * 0.64,
        0.42 + (i % 7) * 0.4 + Math.sin(t + a) * 0.28,
        Math.cos(a) * 2.4,
      )
      f.material.opacity = 0.52 + 0.47 * Math.sin(a + t * 1.85)
    })
  }
}
