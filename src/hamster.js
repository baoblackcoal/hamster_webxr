import { serving } from './food'
import * as T from 'three'
import { group, ball, line, mesh, box, glow, blush, shadow, sides, PI } from './shapes'
const honey = 0xf5a041,
  cream = 0xfff2d5,
  pink = 0xff9c8b,
  coffee = 0x381b1b
const dark = new T.MeshStandardMaterial({ color: 0x321918, roughness: 0.19 })
const furMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
function fur(parent, x, y, z, w, h, d, face = false) {
  const geo = new T.SphereGeometry(1, 96, 64)
  const pos = geo.attributes.position,
    colors = [],
    a = new T.Color(honey),
    b = new T.Color(cream)
  const hairs = [],
    tints = []
  for (let i = 0; i < pos.count; i++) {
    let u = pos.getX(i),
      v = pos.getY(i),
      f = pos.getZ(i)
    const edge = face ? -0.41 + 0.284 * f - 0.073 * Math.cos(u * 6) : f - 0.44 - 0.24 * v
    let k = T.MathUtils.smoothstep(
      (face ? edge - v : edge) + (Math.random() - 0.5) * 0.048,
      -0.075,
      0.075,
    )
    const col = a
      .clone()
      .lerp(b, k)
      .multiplyScalar(0.96 + Math.random() * 0.08)
    colors.push(...col.toArray())
    const px = u * (1 - v * (face ? 0.13 : 0.19))
    pos.setX(i, px)
    if (Math.random() < 0.68 && Math.abs(v) < 0.96) {
      const l = 0.014 + Math.random() * 0.018
      hairs.push(px, v, f, px * (1 + l), v * (1 + l) - 0.018, f * (1 + l))
      tints.push(...col.toArray(), ...col.toArray())
    }
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const obj = mesh(parent, geo, furMat, x, y, z)
  obj.scale.set(w, h, d)
  const hair = new T.BufferGeometry()
  hair.setAttribute('position', new T.Float32BufferAttribute(hairs, 3))
  hair.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  obj.add(
    new T.LineSegments(
      hair,
      new T.LineBasicMaterial({
        transparent: true,
        opacity: 0.098,
        vertexColors: true,
        depthWrite: false,
      }),
    ),
  )
  return obj
}
export function hamster(parent) {
  const pivot = group(parent),
    ground = shadow(pivot, 0, 0.014, 0, 2.22, 1.52, 0.56)
  const root = group(pivot),
    body = fur(root, 0, 0.682, -0.09, 0.727, 0.69, 0.657)
  const head = group(root, 0, 1.25, 0.13)
  fur(head, 0, 0, 0, 0.836, 0.69, 0.698, true)
  const ears = [],
    eyes = [],
    brows = [],
    smiles = [],
    closed = [],
    feet = [],
    paws = [],
    cheeks = [],
    flushes = [],
    whiskers = [],
    arms = []
  ball(root, cream, 0, 0.41, -0.75, 0.14)
  for (const j of sides) {
    const ear = group(head, j * 0.586, 0.486, -0.093)
    ears.push(ear)
    ball(ear, honey, 0, 0, 0, 0.241, 0.258, 0.141)
    ball(ear, 0xffc09a, 0, 0.009, 0.059, 0.211, 0.219, 0.099)
    ball(ear, 0xef8b78, 0, 0.006, 0.086, 0.169, 0.18, 0.09)
    ear.rotation.y = j * 0.26
    const cheek = ball(head, cream, j * 0.385, -0.223, 0.317, 0.427, 0.301, 0.334)
    cheeks.push(cheek)
    const eye = group(head, j * 0.353, 0.089, 0.616)
    eyes.push(eye)
    eye.rotation.y = j * 0.31
    ball(eye, dark, 0, 0, 0, 0.123, 0.139, 0.081)
    ball(eye, glow, -0.032, 0.054, 0.075, 0.032)
    ball(eye, glow, 0.04, -0.032, 0.074, 0.013)
    const arc = line(
      head,
      coffee,
      0.014,
      [j * 0.226, 0.042, 0.685],
      [j * 0.351, 0.095, 0.654],
      [j * 0.455, 0.041, 0.6],
    )
    closed.push(arc)
    const brow = line(
      head,
      coffee,
      0.027,
      [j * 0.198, 0.17, 0.697],
      [j * 0.32, 0.224, 0.655],
      [j * 0.465, 0.299, 0.549],
    )
    brow.name = 'angry-brow'
    brows.push(brow)
    const flush = blush(head, j * 0.488, -0.098, 0.666, 0.35, 0.164)
    flush.rotation.y = j * 0.3
    flushes.push(flush)
    ball(head, cream, j * 0.107, -0.105, 0.674, 0.153, 0.128, 0.099)
    smiles.push(
      line(
        head,
        coffee,
        0.012,
        [0, -0.104, 0.781],
        [j * 0.04, -0.153, 0.778],
        [j * 0.095, -0.151, 0.773],
        [j * 0.134, -0.119, 0.772],
      ),
    )
    for (let n = 0; n < 3; n++) {
      const whisker = line(
        head,
        0xffedd1,
        0.006,
        [j * 0.36, -0.184 + n * 0.042, 0.669],
        [j * 0.68, -0.192 + n * 0.086, 0.63],
        [j * (0.95 + 0.04 * (n % 2)), -0.25 + n * 0.137, 0.545],
      )
      whiskers.push(whisker)
      whisker.castShadow = false
    }
    const foot = group(root, j * 0.414, 0.107, 0.31)
    feet.push(foot)
    ball(foot, pink, 0, 0.014, -0.02, 0.154, 0.101, 0.21)
    for (let n = -1; n <= 1; n++) ball(foot, 0xffb19a, n * 0.078, 0, 0.125, 0.053, 0.074, 0.093)
    const paw = group(root)
    paws.push(paw)
    const arm = ball(root, honey, 0, 0, 0, 0.118, 0.195, 0.12)
    arms.push(arm)
    ball(paw, pink, 0, 0, 0, 0.109, 0.115, 0.09)
    for (let n = -1; n <= 1; n++) ball(paw, 0xffb39e, n * 0.054, 0.052, 0.039, 0.043, 0.071, 0.044)
  }
  const frown = line(
    head,
    coffee,
    0.016,
    [-0.108, -0.194, 0.767],
    [0, -0.146, 0.789],
    [0.108, -0.194, 0.767],
  )
  const nose = group(head, 0, -0.039, 0.782)
  ball(nose, 0xf37d78, 0, 0, 0, 0.078, 0.052, 0.041)
  ball(nose, 0xffc6b8, -0.014, 0.016, 0.037, 0.021, 0.01, 0.006)
  const mouth = ball(head, 0xb44e42, 0, -0.166, 0.76, 0.051, 0.044, 0.019)
  for (let n = -1; n <= 1; n++)
    ball(head, honey, n * 0.065, 0.666, 0.094, 0.046, 0.085 - (n + 1) * 0.012, 0.062).rotation.z =
      -0.61
  const food = serving(root)
  mouth.name = 'mouth'
  const bedding = Array.from({ length: 15 }, (_, i) =>
    box(root, i % 2 ? 0xffcf8a : 0xffdfaa, 0, 0, 0, 0.097, 0.054, 0.128, 0.021),
  )
  const dirtMat = new T.MeshStandardMaterial({ color: 0x864526 }),
    beddingMat = bedding[0].material
  function pose(
    t,
    {
      gaze = 0,
      dig = 0,
      angry = 0,
      catchFly = 0,
      soil = false,
      low = 0,
      walk = 0,
      wash = 0,
      bite = 0,
      joy = 0,
      sleep = 0,
      sniff = 0,
      tilt = 0,
      turn = 0,
      foodSize = 0,
      kind = 'feed',
      pouch = 0,
      cheek = 0,
      tuck = 0,
      stretch = 0,
      yawn = 0,
      feel = 0,
      jump = 0,
      crouch = 0,
      pitch = 0,
      stride = t * 15,
      lift = 0,
    },
  ) {
    const wave = Math.sin(t * 15),
      step = Math.sin(stride),
      breath = Math.sin(t * 3.7),
      bounce = Math.abs(step) * walk
    bedding.forEach((chip, i) => {
      chip.visible = dig > 0.05
      if (!chip.visible) return
      chip.material = soil ? dirtMat : beddingMat
      const arc = (t * 1.5 + i / 15) % 1,
        side = i % 2 ? 1 : -1
      chip.position.set(
        side * (0.293 + arc * (1.13 + 0.364 * Math.sin(i))),
        0.08 + 0.36 * Math.sin(arc * PI),
        (soil ? 0.79 : 1.166) - arc * 0.34,
      )
      chip.scale.setScalar(Math.sin(arc * PI) * dig)
      chip.rotation.set(i + arc * 8, i + arc * 5, i * 0.4)
    })
    root.position.y = lift + 0.032 * bounce
    root.rotation.x = pitch
    root.scale.y *= 1 + 0.067 * jump - 0.11 * crouch
    root.scale.x *= 1 - 0.043 * jump + 0.054 * crouch
    ground.material.opacity = 0.56 / (1 + lift * 4)
    body.scale.y = 0.69 + 0.014 * breath + 0.087 * stretch - 0.17 * low - 0.12 * sleep
    body.scale.z = 0.657 + 0.19 * low
    body.position.y = body.scale.y
    body.position.z = -0.09 - 0.17 * low
    head.position.set(
      0,
      1.27 +
        0.15 * stretch +
        0.018 * breath -
        0.51 * low -
        0.31 * sleep -
        0.048 * joy +
        0.022 * wave * (bite + sniff),
      0.137 + 0.36 * low,
    )
    head.rotation.set(
      gaze + 0.27 * low + 0.42 * sniff + 0.12 * wash - 0.144 * joy + 0.21 * sleep + 0.024 * breath,
      turn,
      tilt + 0.034 * Math.sin(t * 1.9) + 0.112 * joy + 0.32 * sleep,
    )
    nose.position.y = -0.039 + 0.013 * Math.sin(t * 22)
    frown.visible = !!angry && bite < 0.2
    mouth.visible = bite > 0.1 || joy > 0.3 || yawn > 0.12
    mouth.scale.y = 0.015 + 0.045 * (0.5 + 0.5 * wave) + 0.082 * yawn
    mouth.position.y = -0.166 - 0.062 * yawn
    const shut =
      Math.sin(t * 1.65) > 0.996 || sleep > 0.32 || wash > 0.6 || joy > 0.44 || yawn > 0.62
    for (let i = 0; i < 2; i++) {
      let j = i * 2 - 1
      brows[i].visible = !!angry && !shut
      smiles[i].visible = !frown.visible
      eyes[i].scale.y = 1 - angry * 0.32
      eyes[i].rotation.z = j * angry * 0.29
      flushes[i].material.opacity = 0.63 + 0.31 * angry
      eyes[i].visible = !shut
      closed[i].visible = shut
      ears[i].rotation.z =
        j *
        (-0.38 -
          0.42 * sleep -
          0.52 * angry +
          0.085 * Math.sin(t * 4 + i) +
          0.22 * Math.max(0, Math.sin(t * 2.7 + i * 3)) ** 18)
      const swell = pouch * (cheek === j ? 1 : 0.24)
      cheeks[i].scale.set(
        0.427 + 0.113 * swell + 0.018 * wave * bite,
        0.301 + 0.09 * swell,
        0.334 + 0.063 * swell,
      )
      cheeks[i].position.set(
        j * (0.385 + 0.09 * swell),
        -0.223 - 0.034 * swell,
        0.317 + 0.022 * swell,
      )
      flushes[i].position.set(
        j * (0.488 + 0.102 * swell),
        -0.098 - 0.034 * swell,
        0.666 + 0.091 * swell,
      )
      for (let w = 0; w < 3; w++) {
        const whisker = whiskers[i * 3 + w]
        whisker.position.set(j * 0.105 * swell, 0, 0.107 * swell)
        whisker.rotation.z = j * 0.024 * Math.sin(t * 20 + w) * (0.25 + sniff + bite)
      }
      const foot = feet[i]
      foot.position.z = 0.31 - 0.87 * low + j * 0.196 * step * walk - 0.23 * jump
      foot.position.y = 0.107 + 0.121 * Math.max(0, j * Math.cos(stride)) * walk + 0.074 * jump
      const paw = paws[i]
      const py =
        0.637 +
        0.023 * breath -
        0.57 * low +
        0.08 * dig * wave +
        wash * (0.53 + 0.187 * Math.sin(t * 9)) +
        0.196 * bite +
        0.27 * stretch +
        0.09 * feel * Math.sin(t * 8 + j) +
        0.09 * jump +
        0.9 * catchFly
      paw.position.set(
        tuck * 0.114 +
          j *
            (0.266 + 0.13 * stretch - 0.132 * bite + 0.049 * wash + 0.057 * low - 0.14 * catchFly),
        py + 0.11 * Math.max(0, -j * Math.cos(stride)) * walk,
        0.635 +
          0.088 * low +
          0.215 * dig * Math.max(0, wave) +
          0.165 * wash +
          0.172 * bite -
          j * step * 0.154 * walk +
          0.22 * jump,
      )
      paw.rotation.z = j * (0.35 + low * 2)
      const start = new T.Vector3(j * 0.43, 0.73 - 0.31 * low, 0.31)
      const arm = arms[i]
      arm.position.copy(start).lerp(paw.position, 0.44)
      arm.scale.y = start.distanceTo(paw.position) * 0.53
      arm.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        paw.position.clone().sub(start).normalize(),
      )
    }
    food.show(foodSize > 0 ? kind : null)
    food.rotation.x = kind === 'water' ? -0.5 * bite : 0
    food.scale.setScalar(foodSize)
    food.position.set(
      0.14 * tuck,
      (kind === 'water' ? 0.997 : 0.883) + 0.096 * Math.abs(tuck) + 0.021 * wave - 0.54 * low,
      (kind === 'water' ? 1.026 : 0.878) + 0.15 * low,
    )
    food.rotation.z = 0.129 * wave
  }
  return { pivot, root, head, pose, ground, mouth }
}
