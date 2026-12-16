import * as T from 'three'
import { group, ball, mesh, shadow, v } from '../shapes'

function loft(parent, material, sections) {
  const points = [],
    uv = [],
    indices = []
  const n = 28
  for (let i = 0; i < sections.length; i++) {
    const [x, y, z, w, h, tilt = 0] = sections[i]
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * Math.PI * 2
      const dx = w * Math.cos(a),
        dy = h * Math.sin(a)
      points.push(
        x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
        y + dx * Math.sin(tilt) + dy * Math.cos(tilt),
        z,
      )
      uv.push(j / n, i / (sections.length - 1))
      if (j && i) {
        const k = i * (n + 1) + j
        indices.push(k - n - 2, k - n - 1, k - 1, k - n - 1, k, k - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return mesh(parent, geo, material)
}
export function cradle(world) {
  const pair = group(world)
  pair.name = 'cupped-hands'
  const skin = new T.MeshStandardMaterial({
    color: 0xffbb94,
    roughness: 0.72,
    emissive: 0x7c2c21,
    emissiveIntensity: 0.18,
    side: T.DoubleSide,
  })
  const nails = new T.MeshStandardMaterial({ color: 0xffc0aa, roughness: 0.48 })
  const knit = new T.MeshStandardMaterial({ color: 0x6d9f84, roughness: 1, side: T.DoubleSide })
  for (const side of [-1, 1]) {
    const hand = group(pair)
    hand.scale.x = side
    loft(hand, skin, [
      [0.48, 0.02, -0.61, 0.36, 0.09, 0.37],
      [0.52, -0.038, -0.44, 0.51, 0.19, 0.31],
      [0.53, -0.095, -0.16, 0.55, 0.22, 0.26],
      [0.54, -0.132, 0.16, 0.57, 0.231, 0.18],
      [0.515, -0.048, 0.46, 0.56, 0.232, 0.11],
      [0.514, -0.045, 0.73, 0.536, 0.242, 0.13],
      [0.56, -0.18, 0.97, 0.452, 0.232, 0.12],
      [0.66, -0.32, 1.32, 0.37, 0.22, 0.08],
      [0.71, -0.46, 1.77, 0.39, 0.24],
      [0.86, -0.64, 2.43, 0.48, 0.33],
    ])
    for (let i = 0; i < 4; i++) {
      const x = 0.145 + i * 0.246
      const r = 0.134 - i * 0.004
      const y = 0.096 + Math.max(0, i - 1) * 0.105
      const z = -1.55 + [0.14, 0, 0.08, 0.32][i]
      const tx = x - 0.045 * i
      loft(hand, skin, [
        [tx, y + 0.53, z, 0.006, 0.006],
        [tx, y + 0.49, z + 0.018, 0.082, 0.076],
        [tx, y + 0.41, z + 0.065, r * 0.92, 0.132],
        [tx, y + 0.31, z + 0.14, r, 0.152],
        [tx, y + 0.236, z + 0.22, r * 0.96, 0.137],
        [tx, y + 0.206, z + 0.26, r, 0.14],
        [x, y + 0.08, -0.88, r, 0.121],
        [x, y + 0.032, -0.71, r * 1.02, 0.125],
        [x, y - 0.07, -0.48, r * 1.06, 0.151],
        [x, y - 0.15, -0.26, r * 0.98, 0.141],
      ])
    }
    loft(hand, skin, [
      [0.83, 0.69, -0.3, 0.012, 0.012],
      [0.88, 0.657, -0.26, 0.12, 0.115],
      [0.943, 0.6, -0.17, 0.158, 0.174],
      [0.994, 0.49, 0.01, 0.166, 0.19],
      [0.98, 0.373, 0.16, 0.17, 0.175],
      [0.936, 0.286, 0.29, 0.194, 0.196],
      [0.869, 0.172, 0.47, 0.216, 0.218],
      [0.793, 0.036, 0.646, 0.26, 0.244],
      [0.712, -0.07, 0.824, 0.237, 0.227],
      [0.672, -0.156, 0.963, 0.157, 0.177],
    ])
    const nail = ball(hand, nails, 1.022, 0.63, -0.123, 0.102, 0.027, 0.127)
    nail.rotation.set(0.74, 0.05, -0.55)
    loft(hand, knit, [
      [0.67, -0.331, 1.19, 0.417, 0.287],
      [0.68, -0.346, 1.24, 0.461, 0.315],
      [0.71, -0.46, 1.69, 0.47, 0.337],
      [0.82, -0.65, 2.23, 0.56, 0.4],
      [0.98, -1.12, 3.5, 0.61, 0.49],
    ])
    for (let j = 0; j < 36; j++) {
      const a = (j * Math.PI) / 18
      ball(
        hand,
        knit,
        0.7 + 0.448 * Math.cos(a),
        -0.401 + 0.305 * Math.sin(a),
        1.43,
        0.048,
        0.047,
        0.252,
      ).rotation.x = 0.24
    }
  }
  shadow(pair, 0, 0.217, 0.225, 1.58, 1.66, 0.62)
  pair.visible = false
  return pair
}
