import * as T from 'three'
import { v, shadow } from '../shapes'

// 将羽状复叶、花茎和花瓣写到一张顶点网格，头显每帧只需要一次绘制。
export function ferns(world, flowers) {
  const points = [],
    color = [],
    index = []
  let random = 122
  const rand = () => (random = (Math.imul(1664525, random) + 1013904223) >>> 0) / 4294967296
  function leaf(p, d, width, tint, bend = 0) {
    const axis = d.clone().normalize()
    let side = axis
      .clone()
      .cross(v(0, 0.46, 1))
      .normalize()
    const normal = side.clone().cross(axis)
    const c = new T.Color(tint)
    for (let k = 0; k <= 6; k++) {
      const u = k / 6
      const center = p
        .clone()
        .addScaledVector(d, u)
        .addScaledVector(normal, bend * u * u)
      for (const j of [-1, 0, 1]) {
        const n = points.length / 3
        const a = Math.sin(Math.PI * u ** 0.8)
        const q = center
          .clone()
          .addScaledVector(side, width * a * j)
          .addScaledVector(normal, j === 0 ? a * width * 0.31 : 0)
        points.push(...q.toArray())
        color.push(
          ...c
            .clone()
            .multiplyScalar((0.48 + 0.6 * u) * (j === 0 ? 1.28 : 0.93))
            .toArray(),
        )
        if (k && j !== -1) index.push(n - 4, n - 3, n, n - 4, n, n - 1)
      }
    }
  }
  for (const [x, z, h] of [
    [-2.8, -1.55, 1.31],
    [-3.9, -0.96, 1.26],
    [-1.9, -1.49, 0.93],
    [5.97, -1.08, 0.74],
    [6.45, 0.22, 1.36],
    [-5.16, 2.51, 0.73],
    [5.31, 2.16, 0.47],
    [-5.76, -4.02, 1.24],
    [-4.45, 4.97, 0.56],
    [4.99, 4.45, 0.61],
    [1.86, -6.04, 0.78],
  ]) {
    const p = v(x, 0.018, z)
    shadow(world, x, 0.019, z, 2.5, 1.45, 0.58)
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4
      const dir = v(Math.cos(a), 0, Math.sin(a))
      const len = h * (0.4 + 0.57 * rand())
      const d = dir
        .clone()
        .multiplyScalar(0.27 + 0.67 * rand())
        .add(v(0, len, 0))
      const tint = [0x68933a, 0x668931, 0x48672c, 0x9fb74a, 0x678235][j % 5]
      if (j % 3 === 0) {
        leaf(p, d, 0.014, 0x697c27, 0.06)
        for (let k = 1; k < 10; k++)
          for (const side of [-1, 1]) {
            const u = k / 10
            const b = p.clone().addScaledVector(d, u)
            const e = v(side * 0.21, 0.07, -side * 0.09)
              .multiplyScalar(h * (1 - u * 0.67))
              .addScaledVector(d, 0.097)
            leaf(b, e, 0.051 * h * (1 - u * 0.46), tint, 0.047)
          }
      } else leaf(p, d.multiplyScalar(0.59), 0.091 * h, tint, 0.13)
    }
    for (let j = 0; j < 7; j++) {
      const center = p
        .clone()
        .add(v((rand() - 0.5) * 1.48, h * (0.42 + rand() * 0.57), rand() * 0.5))
      flowers.blooms.push(center)
      leaf(p, center.clone().sub(p), 0.013, 0x547528)
      const r = 0.074 + rand() * 0.127
      for (let k = 0; k < 12; k++) {
        const u = (k * Math.PI) / 6
        const ray = v(Math.cos(u), Math.sin(u) * 0.78, -Math.sin(u) * 0.53)
        leaf(center, ray.clone().multiplyScalar(r), 0.029, j % 4 === 1 ? 0xffb828 : 0xfff8e2, 0.046)
        leaf(center.clone().add(v(0, 0, 0.025)), ray.multiplyScalar(0.052), 0.022, 0xffb71e, 0.012)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const plant = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.85 }),
  )
  plant.castShadow = plant.receiveShadow = true
  world.add(plant)
}
