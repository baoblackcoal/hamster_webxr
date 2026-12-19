import { handSurface } from './contact'
import { serving } from './food'
import * as T from 'three'
import { ball, group, mesh, line, flower, blush, glow, shadow, sides, v, PI } from './shapes'
const skin = 0xffc29a,
  hair = 0x703920,
  cocoa = 0x54271a,
  leaf = 0x84bba0,
  vanilla = 0xfff4d6
// 全景和捧起时能看到整条袖子。让两段袖子始终连接肩、肘和随手移动的袖口。
function sleeve(parent, r) {
  const part = mesh(parent, new T.CapsuleGeometry(r, 1, 8, 24), leaf)
  const points = part.geometry.attributes.position
  const original = points.array.slice()
  const axis = v(0, 1, 0),
    delta = v()
  return (a, b) => {
    delta.subVectors(b, a)
    const extra = 0.5 * (delta.length() - 1)
    for (let i = 0; i < points.count; i++) {
      const y = original[3 * i + 1]
      points.setY(i, y + Math.sign(y) * extra)
    }
    points.needsUpdate = true
    part.geometry.computeBoundingSphere()
    part.quaternion.setFromUnitVectors(axis, delta.normalize())
    part.position.lerpVectors(a, b, 0.5)
  }
}
export function keeper(parent) {
  const g = group(parent),
    neck = group(g, -2.94, 2.36, -2.17)
  ball(g, leaf, -3.14, -0.37, -2.74, 1.81, 1.79, 1.18)
  ball(g, skin, -2.98, 0.92, -2.25, 0.52, 0.82, 0.57)
  for (const j of sides) {
    ball(g, vanilla, -2.92 + j * 0.49, 0.79, -1.775, 0.579, 0.224, 0.414).rotation.z = j * 0.28
  }
  const face = group(neck)
  ball(face, hair, 0, 0.025, -0.435, 1.78, 1.755, 1.52)
  ball(face, skin, 0, -0.07, 0.031, 1.436, 1.412, 1.353)
  const eyes = []
  for (const j of sides) {
    ball(face, hair, j * 1.36, -0.183, -0.14, 0.55, 1.246, 1.062).rotation.z = j * 0.232
    ball(face, 0x66321f, j * 1.458, -0.73, 0.084, 0.502, 0.744, 0.832).rotation.z = j * 0.458
    ball(face, skin, j * 1.326, -0.245, 0.37, 0.259, 0.341, 0.253)
    ball(face, 0xe99077, j * 1.395, -0.219, 0.551, 0.108, 0.171, 0.077)
    const eye = group(face, j * 0.58, -0.134, 1.247)
    eye.rotation.y = j * 0.39
    eyes.push(eye)
    ball(eye, 0xfff7e9, 0, 0, 0, 0.301, 0.29, 0.134)
    ball(eye, 0x562a17, 0.031, -0.041, 0.056, 0.226, 0.261, 0.129)
    ball(eye, 0x301410, 0.026, -0.008, 0.112, 0.172, 0.202, 0.084)
    ball(eye, glow, -0.022, 0.095, 0.197, 0.058)
    ball(eye, glow, 0.133, -0.041, 0.19, 0.026)
    line(
      eye,
      cocoa,
      0.027,
      [-j * 0.252, 0.123, 0.053],
      [0, 0.281, 0.063],
      [j * 0.203, 0.217, 0.053],
      [j * 0.322, 0.111, 0.018],
      [j * 0.39, 0.14, -0.013],
    )
    line(
      face,
      cocoa,
      0.034,
      [j * 0.292, 0.293, 1.309],
      [j * 0.505, 0.407, 1.196],
      [j * 0.758, 0.405, 1.094],
      [j * 0.907, 0.333, 0.989],
    )
    const flush = blush(face, j * 0.785, -0.461, 1.135, 0.723, 0.431)
    flush.rotation.set(0.3, j * 0.538, 0)
    const lock = ball(face, hair, j * 1.318, 0.34, 0.729, 0.29, 0.995, 0.382)
    lock.rotation.z = j * 0.146
    for (let n = 0; n < 3; n++) {
      ball(
        face,
        0xe98b71,
        j * (0.717 + n * 0.081),
        -0.435 + 0.054 * (n % 2),
        1.163 - n * 0.054,
        0.023,
      )
    }
  }
  ball(face, skin, 0, -0.417, 1.331, 0.133, 0.104, 0.115)
  line(
    face,
    0xa04230,
    0.022,
    [-0.294, -0.682, 1.217],
    [-0.184, -0.744, 1.215],
    [0, -0.768, 1.211],
    [0.183, -0.744, 1.215],
    [0.294, -0.682, 1.217],
  )
  // 刘海分成独立发束，露出眉眼。
  ball(face, hair, 0, 1, -0.01, 1.574, 0.894, 1.418)
  for (let i = -3; i <= 3; i++) {
    const b = group(face, i * 0.338, 1.066, 1.139 - 0.044 * i * i)
    b.rotation.y = i * 0.266
    ball(
      b,
      i % 2 ? hair : 0x773e25,
      0,
      0,
      0,
      0.385,
      0.638 + 0.077 * Math.cos(i * 2),
      0.298,
    ).rotation.z = i < 1 ? -0.489 : 0.445
  }
  const pin = flower(face, -1.119, 0.681, 1.285, 0.313, 0xffe389)
  pin.rotation.y = -0.57
  const upper = sleeve(g, 0.55),
    fore = sleeve(g, 0.458)
  const shoulder = v(-4.07, 0.38, -2.41),
    elbow = v(),
    wrist = v()
  // 右手局部坐标沿 X 轴伸向仓鼠，手腕与袖口一起移动。
  const arm = group(g),
    palm = group(arm)
  const cuff = group(arm, -0.961, 0.042, 0)

  for (let i = 0; i < 12; i++) {
    const band = ball(
      cuff,
      0x99cbb0,
      -0.168,
      Math.cos((i * PI) / 6) * 0.378,
      Math.sin((i * PI) / 6) * 0.378,
      0.36,
      0.094,
      0.104,
    )
    band.rotation.x = (i * PI) / 6
  }
  ball(palm, skin, -0.807, 0.014, 0, 0.566, 0.252, 0.368)
  ball(palm, skin, -0.17, 0, 0, 0.721, 0.227, 0.525)
  const digits = []
  for (let i = 0; i < 4; i++) {
    const finger = group(palm, 0.204, 0.005, (i - 1.5) * 0.234)
    digits.push(finger)
    const len = [0.814, 0.891, 0.807, 0.664][i]
    ball(finger, skin, len * 0.463, 0, 0, len * 0.61, 0.128, 0.133)
    ball(finger, 0xffd0b1, len * 0.859, 0.095, 0, 0.119, 0.038, 0.086)
  }
  const thumb = ball(palm, skin, -0.047, 0.019, 0.441, 0.488, 0.151, 0.176)
  thumb.rotation.y = -0.412
  const surface = handSurface()
  const skinParts = []
  palm.traverse((o) => {
    if (o.isMesh) skinParts.push(o)
  })
  arm.name = 'keeper-arm'
  digits[0].name = 'stroking-finger'
  const up = v(0, 1, 0),
    away = v(-1, 0, 0),
    forward = v(0, 0, 1),
    down = v(0, -1, 0)
  const lip = v(),
    tip = v()
  function protect(pet, state) {
    if (!g.visible || !arm.visible) return
    pet.surface.update()
    arm.updateWorldMatrix(true, true)
    if (state.pose.withdraw > 0.75) {
      // 指腹靠近嘴边，合齿时缩手，实际接触距离交给同一套毛面碰撞限制。
      const touch = T.MathUtils.smoothstep(state.pose.withdraw, 0.75, 1)
      pet.mouth.getWorldPosition(lip)
      tip.set(0.93, 0, 0).applyMatrix4(digits[0].children[0].matrixWorld)
      lip.x += 0.075 - 0.18 * (1 - state.pose.snap)
      lip.z += 0.024
      arm.position.addScaledVector(lip.sub(tip), touch)
      arm.updateWorldMatrix(true, true)
    }
    surface.clear()
    for (const o of skinParts) surface.ellipsoid(o.matrixWorld)
    const direction =
      state.mode === 'pet'
        ? up
        : state.mode === 'feed' || state.pose.scratch
          ? forward
          : state.onHand || state.mode === 'carry'
            ? down
            : away
    const correction = surface.push(pet.surface, null, direction)
    arm.position.add(correction)
    wrist.set(-1.17, 0.042, 0).applyQuaternion(arm.quaternion).add(arm.position)
    elbow.set(-5.24, 0.469, Math.max(-0.32, wrist.z * 0.88 - 0.45))
    upper(shoulder, elbow)
    fore(elbow, wrist)
  }
  const snack = serving(palm, 1.108, -0.032, -0.321)
  snack.scale.setScalar(0.89)
  snack.rotation.z = -0.704
  const garden = document.body.classList.contains('garden')
  let greeting = 0
  const shade = shadow(g, 0, 0.016, 0, 2.97, 1.678)
  function pose(t, pet, action, mix, restX, petY, foodVisible, withdraw = 0) {
    const grabbing = action === 'carry'
    if (grabbing || withdraw) mix = grabbing ? 1 : withdraw
    const f = Math.sin(t * 1.431)
    neck.position.y = 2.36 + 0.038 * f + 0.144 * mix + (action === 'pet' ? 0.304 * mix : 0)
    neck.rotation.set(
      0.245 + 0.028 * f + 0.057 * mix - 0.14 * petY,
      0.567 + 0.088 * pet.x,
      -0.188 + 0.027 * f - 0.063 * mix,
      'YXZ',
    )
    for (const eye of eyes) eye.scale.y = Math.sin(t * 1.323 + 2) > 0.997 ? 0.058 : 1
    // 网页拖动时从腹部下方托起，手指环在身体外侧，避免悬在耳朵上。
    const holding = action === 'hold' || grabbing,
      feeding = action === 'feed',
      stroking = action === 'pet'
    const x = withdraw ? pet.x - 1.09 : holding ? pet.x - 0.12 : pet.x - (feeding ? 1.663 : 0.97)
    const y = withdraw
      ? 1.16
      : holding
        ? petY - 0.29
        : stroking
          ? 1.745 + 0.035 * Math.cos(t * 6)
          : 1.092
    const z = withdraw
      ? pet.z + 1.15
      : holding
        ? pet.z
        : pet.z + (stroking ? 0.54 + 0.155 * Math.sin(t * 5) : 1.081)
    arm.position.set(
      T.MathUtils.lerp(restX, x, mix),
      T.MathUtils.lerp(0.249, y, mix) + Math.sin(PI * mix) * (holding ? 0.025 : 0.4),
      T.MathUtils.lerp(0.095, z, mix),
    )
    arm.rotation.y = -0.189 * (1 - mix)
    arm.rotation.z = (stroking ? 0.482 : feeding ? 0.154 : holding ? 0.081 : 0) * mix
    palm.rotation.z = -arm.rotation.z * 0.705
    if (stroking) arm.position.y -= 0.107 * mix
    if (holding) arm.position.y += 0.081 * mix
    palm.rotation.x = holding ? -PI * mix : 0
    if (garden) {
      const lift = action === 'idle' && !withdraw ? greeting : 0
      arm.position.lerp(v(-1.24 + 0.08 * Math.sin(t * 6.3), 1.76, -1.08), lift)
      arm.rotation.z = T.MathUtils.lerp(arm.rotation.z, 1.33 + 0.235 * Math.sin(t * 6.3), lift)
      palm.rotation.x += 1.56 * lift
    }
    for (let i = 0; i < 4; i++) {
      digits[i].rotation.z = -0.195 * (1 - mix) - mix * (holding ? 0.324 : !i ? 0.082 : 0.53)
      if (garden && action === 'idle') digits[i].rotation.z += (1.5 - i) * 0.147 * greeting
      if (stroking) digits[i].rotation.z = -0.195 * (1 - mix) - mix * (i === 0 ? 0.47 : 0.17)
      if (grabbing) digits[i].rotation.z = i === 0 || i === 3 ? -0.42 : -0.27
      digits[i].scale.x = 1 - (holding || i === 0 ? 0 : mix * 0.46)
    }
    thumb.position.z = grabbing ? 0.56 : 0.441 - (feeding ? 0.604 * mix : 0)
    thumb.position.x = grabbing ? -0.09 : -0.047 + (feeding ? 0.746 * mix : 0)
    snack.show(foodVisible)
    snack.rotation.z = foodVisible === 'water' ? 0 : -0.704
    shade.position.x = arm.position.x
    shade.position.z = arm.position.z
    shade.material.opacity = 0.37 / (1 + arm.position.y * 4)
  }
  return {
    g,
    protect,
    pose,
    neck,
    arm,
    snack,
    wave(value) {
      greeting = value
    },
  }
}
