import * as T from 'three'
import { group, ball, mesh, v } from './shapes'
import { coat } from './mochi'
const skin = new T.MeshStandardMaterial({
  color: 0xfab9ac,
  roughness: 0.6,
  emissive: 0xff846e,
  emissiveIntensity: 0.093,
})
const keratin = new T.MeshStandardMaterial({
  color: 0xffc1ad,
  roughness: 0.36,
  emissive: 0xffbca3,
  emissiveIntensity: 0.15,
})
// 沿弯曲的指节生成变截面，甲根藏进指腹，尖端朝掌心略弯。
function profile(path, radii) {
  const g = new T.BufferGeometry(),
    p = [],
    idx = []
  const curve = new T.CatmullRomCurve3(path)
  const n = 12
  for (let i = 0; i < radii.length; i++) {
    const t = i / (radii.length - 1),
      center = curve.getPoint(t),
      tangent = curve.getTangent(t)
    const a = v()
        .crossVectors(v(0, 1, 0), tangent)
        .normalize(),
      b = v().crossVectors(tangent, a)
    for (let k = 0; k < n; k++) {
      const rad = (k * 2 * Math.PI) / n
      p.push(
        ...center
          .clone()
          .addScaledVector(a, Math.cos(rad) * radii[i])
          .addScaledVector(b, Math.sin(rad) * radii[i])
          .toArray(),
      )
      if (i) {
        const left = i * n + k,
          right = i * n + ((k + 1) % n)
        idx.push(left - n, right - n, left, right - n, right, left)
      }
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const finger = profile(
  [v(0, 0, 0), v(0, 0.012, 0.05), v(0, 0.005, 0.088), v(0, -0.01, 0.118)],
  [0, 0.029, 0.035, 0.036, 0.035, 0.033, 0.028, 0.019, 0],
)
const nail = profile(
  [v(0, 0.022, 0.081), v(0, 0.017, 0.108), v(0, 0.002, 0.122)],
  [0, 0.01, 0.011, 0.01, 0.007, 0.004, 0.001],
)
function digit(parent, x, y, z, angle, size) {
  const joint = group(parent, x, y, z)
  joint.rotation.y = angle
  joint.scale.setScalar(size)
  mesh(joint, finger, skin)
  const claw = mesh(joint, nail, keratin)
  claw.name = 'claw'
  claw.castShadow = false
  return joint
}
export function forepaw(parent, j) {
  const paw = group(parent)
  paw.name = 'paw'
  ball(paw, skin, 0, 0, 0, 0.067, 0.096, 0.067)
  ball(paw, 0xf58f86, -j * 0.043, 0, -0.023, 0.024, 0.063, 0.043)
  const fingers = []
  for (let i = 0; i < 4; i++) {
    const n = i - 1.5
    const joint = digit(
      paw,
      j * 0.016,
      n * 0.049,
      0.015 - 0.004 * n * n,
      -j * 0.86,
      1.075 - 0.049 * n * n,
    )
    joint.rotation.order = 'YXZ'
    joint.rotation.z = (-j * Math.PI) / 2
    joint.rotation.x = -0.08 * n
    fingers.push(joint)
  }
  paw.grip = (grip, phase) => {
    fingers.forEach((joint, i) => {
      joint.rotation.y = -j * (0.58 + 0.456 * grip + 0.064 * Math.sin(phase + i * 0.44) * grip)
    })
  }
  return paw
}
export function hindpaw(parent, j) {
  const foot = group(parent)
  foot.name = 'foot'
  // 趾尖留在垫面上，只有脚掌和脚踝绕趾根抬起。
  const heel = group(foot, 0, 0, 0.097)
  heel.name = 'heel'
  const ankle = coat(heel, 'ankle', 0, 0.064, -0.183, 0.128, 0.134, 0.16)
  const pad = ball(heel, skin, 0, 0.011, -0.097, 0.113, 0.062, 0.152)
  ball(heel, 0xf48a85, 0, -0.047, -0.077, 0.068, 0.013, 0.075)
  foot.rise = (amount) => {
    heel.rotation.x = 1.04 * amount
    ankle.position.set(-j * 0.014 * amount, 0.091 - 0.095 * amount, -0.183 - 0.196 * amount)
    ankle.scale.set(0.128 + 0.026 * amount, 0.134 + 0.064 * amount, 0.16 + 0.108 * amount)
    pad.position.z = -0.097 - 0.041 * amount
    pad.scale.z = 0.152 + 0.041 * amount
    pad.scale.x = 0.113 - 0.034 * amount
  }
  for (let n = -2; n <= 2; n++) {
    const joint = digit(
      foot,
      n * 0.046,
      -0.023,
      0.097 - 0.012 * n * n,
      0.092 * n,
      1.25 - 0.123 * n * n,
    )
    joint.rotation.x = 0.017
    joint.scale.y *= 1.32
    joint.scale.z *= 0.89
    const claw = joint.getObjectByName('claw')
    claw.scale.y = 0.66
    claw.position.y = 0.002
    ball(joint, 0xff9c94, 0, -0.017, 0.058, 0.018, 0.007, 0.026)
  }
  return foot
}
