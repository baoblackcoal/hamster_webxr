import * as T from 'three'
import { gardenLayout } from './platform'
import { group, ball, flower, line, mesh, cyl, ring, shadow, v, PI, sides } from './shapes'

export function soilBath(world, batch) {
  const root = group(world, ...gardenLayout.soil)
  root.name = 'soil-pot'
  shadow(root, 0, 0.014, 0, 2.7, 2.5)
  const clay = 0xd17349
  // 陶盆留出内壁，土面低于盆沿时也能看到深度。
  mesh(
    root,
    new T.CylinderGeometry(1.02, 0.84, 0.46, 64, 1, true),
    new T.MeshStandardMaterial({ color: clay, side: T.DoubleSide }),
    0,
    0.25,
    0,
  )
  cyl(root, clay, 0, 0.05, 0, 0.86, 0.07)
  ring(root, 0xffb679, 0, 0.456, 0, 1.006, 0.067).rotation.x = PI / 2
  ring(root, 0xffdba1, 0, 0.33, 0, 0.975, 0.021).rotation.x = PI / 2
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.44
    const f = flower(root, 0.93 * Math.sin(a), 0.216, 0.93 * Math.cos(a), 0.085)
    f.rotation.y = a
  }
  const spade = group(root, -0.72, 0.35, -0.34)
  spade.rotation.z = 0.39
  ball(spade, 0x6dafa1, 0, 0.02, 0, 0.159, 0.23, 0.05)
  cyl(spade, 0xffce85, 0, 0.28, 0, 0.042, 0.37)
  ring(spade, 0x52aa98, 0, 0.55, 0, 0.11, 0.033)
  batch(root)
  const dirt = group(root)
  dirt.name = 'soil'
  const disk = new T.RingGeometry(0, 0.96, 48, 12)
  const surface = mesh(dirt, disk, 0x774029)
  surface.rotation.x = -PI / 2
  const granules = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial(),
    285,
  )
  dirt.add(granules)
  const pebble = new T.Object3D()
  const grains = Array.from({ length: granules.count }, (_, i) => {
    const r = 0.9 * Math.sqrt(Math.random()),
      a = i * 2.4
    granules.setColorAt(i, new T.Color([0x743b26, 0xa05c3c, 0x623421, 0x904629, 0xb97749][i % 5]))
    return [r * Math.sin(a), r * Math.cos(a), 0.041 + Math.random() * 0.063, Math.random() * PI]
  })
  let amount = 0.84,
    target = 0.84,
    pit = 0,
    till = -1
  function fill() {
    target = 1
    till = 0.95
  }
  function update(dt, dig) {
    if (dig > 0.1 && till <= 0) {
      target = Math.max(0.18, target - dt * dig * 0.106)
      pit = Math.min(1, pit + dt * dig * 0.75)
    }
    amount = T.MathUtils.damp(amount, target, 6, dt)
    if (till > 0) {
      pit = T.MathUtils.damp(pit, 0, 7, dt)
      till -= dt
    }
    dirt.position.y = 0.17 + 0.25 * amount
    dirt.scale.setScalar(0.916 + amount * 0.084)
    if (dirt.userData.pit !== pit) {
      dirt.userData.pit = pit
      const depth = (x, z) =>
        pit *
        (0.076 * Math.exp(-((Math.abs(x) - 0.61) ** 2 + z * z) * 10) -
          0.145 * Math.exp(-(x * x + (z - 0.39) ** 2) * 7))
      grains.forEach(([x, z, r, a], i) => {
        pebble.position.set(x, depth(x, z), z)
        pebble.scale.set(r, r * 0.69, r)
        pebble.rotation.set(a, 0, i)
        pebble.updateMatrix()
        granules.setMatrixAt(i, pebble.matrix)
      })
      granules.instanceMatrix.needsUpdate = true
      const points = disk.attributes.position
      for (let i = 0; i < points.count; i++) points.setZ(i, depth(points.getX(i), -points.getY(i)))
      disk.attributes.position.needsUpdate = true
      disk.computeVertexNormals()
    }
    const level = Math.round(amount * 100)
    if (document.body.dataset.soil !== String(level)) document.body.dataset.soil = level
  }
  return {
    root,
    fill,
    update,
    get height() {
      return dirt.position.y
    },
    get full() {
      return target > 0.97
    },
    get filling() {
      return till > 0
    },
  }
}

function butterfly(world, batch) {
  const insect = group(world)
  insect.name = 'butterfly'
  const edge = 0x263258
  ball(insect, edge, 0, 0, 0, 0.035, 0.19, 0.04)
  ball(insect, edge, 0, 0.16, 0.018, 0.05)
  const wings = sides.map((j) => {
    line(insect, edge, 0.008, [0, 0.17, 0], [0.04 * j, 0.26, 0.03], [0.1 * j, 0.3, 0.04])
    ball(insect, edge, j * 0.1, 0.3, 0.04, 0.015)
    const wing = group(insect)
    for (const n of [0, 1]) {
      const lobe = group(wing, j * (n ? 0.16 : 0.205), n ? -0.107 : 0.096, 0)
      lobe.rotation.z = j * (n ? 0.61 : -0.93)
      lobe.scale.set(n ? 0.128 : 0.153, n ? 0.177 : 0.25, 0.026)
      ball(lobe, edge, 0, 0, 0, 1)
      ball(lobe, n ? 0x498de9 : 0x27cbe4, 0, -0.09, 0, 0.84, 0.74, 1.14)
      ball(lobe, 0x94ffec, 0, -0.33, 0, 0.56, 0.49, 1.24)
      for (const k of [-1, 0, 1])
        ball(lobe, 0xfff8d4, 0.39 * k, 0.82 - k * k * 0.09, 0, 0.104, 0.07, 0.81)
      if (n) ball(lobe, 0xffb03c, 0, -0.48, 0, 0.28, 0.25, 1.29)
    }
    batch(wing)
    return wing
  })
  return { insect, wings }
}

export function garden(world, batch) {
  const bed = group(world),
    blooms = []
  const colors = [0xff7a83, 0xfffaf1, 0xffb226, 0xcb94ff, 0xff95c3]
  for (const [x, z, height] of [
    [-5.62, -1.15, 1.07],
    [-1.72, -3.14, 1.3],
    [5.83, -0.7, 1.04],
    [6.49, 2.87, 0.72],
    [-7.12, 0.39, 0.86],
    [-5.72, 4.13, 0.59],
    [4.81, 5.13, 0.55],
    [7.26, 0.76, 0.86],
    [-4.09, -5.21, 0.92],
    [-2.37, -6.13, 0.74],
    [2.96, -5.78, 0.83],
    [-2.12, 6.61, 0.36],
    [3.2, 6.19, 0.41],
  ]) {
    const tuft = group(bed, x, 0, z)
    for (const j of [-1, 0, 1]) {
      const h = height * (j === 0 ? 1 : 0.53 + Math.random() * 0.26)
      const side = j * 0.31,
        front = j === 0 ? 0 : 0.11
      line(
        tuft,
        0x609b46,
        0.024,
        [side * 0.4, 0, 0],
        [side * 0.71, h * 0.58, 0.04],
        [side, h, front],
      )
      for (const k of sides)
        ball(
          tuft,
          k === 1 ? 0x87c757 : 0x619d43,
          side * 0.66 + k * 0.098,
          h * 0.35 + k * 0.06,
          0.041,
          0.084,
          0.191,
          0.054,
        ).rotation.z = -k * 0.83
      const daisy = flower(
        tuft,
        side,
        h,
        front,
        j ? 0.154 : 0.236,
        colors[(blooms.length + j + 5) % 5],
      )
      daisy.rotation.x = -0.66
      daisy.rotation.y = -x * 0.091
    }
    blooms.push(v(x, height + 0.151, z + 0.115))
    shadow(tuft, 0, 0.012, 0, 1.4, 0.59)
  }
  batch(bed)
  const { insect, wings } = butterfly(world, batch)
  const from = v(1.84, 2.8, 0.65),
    to = v(),
    delta = v()
  let phase = 'fly',
    age = 0,
    duration = 4.5,
    index = 1,
    side = -1,
    ready = 10,
    arc = 1.25
  to.copy(blooms[index])
  function next(id, dest, seconds, rise) {
    from.copy(insect.position)
    phase = id
    age = 0
    duration = seconds
    arc = rise
    to.copy(dest)
    side = Math.sign(to.x - from.x) || 1
  }
  function fly() {
    index = (index + 1 + Math.floor(Math.random() * (blooms.length - 1))) % blooms.length
    const distance = insect.position.distanceTo(blooms[index])
    next('fly', blooms[index], 2.8 + distance * 0.34 + Math.random(), 1.65 + Math.random() * 0.94)
  }
  function update(t, dt, canPlay, origin = { x: 0, z: 0 }) {
    age += dt
    ready -= dt
    const nectar = phase === 'nectar'
    const f = Math.min(1, age / duration),
      k = T.MathUtils.smoothstep(f, 0, 1),
      arch = Math.sin(PI * f)
    insect.position.lerpVectors(from, to, k)
    if (nectar) insect.position.y += 0.014 * Math.sin(t * 6)
    else {
      const sway = phase === 'escape' ? 0.1 : 0.35
      delta.set(sway * Math.sin(t * 2.3), arc + 0.16 * Math.sin(t * 5), sway * Math.cos(t * 1.5))
      insect.position.addScaledVector(delta, arch)
    }
    insect.rotation.set(
      nectar ? 0.38 : 0.23 * Math.sin(t * 3),
      0.36 * Math.sin(t * 1.73),
      nectar ? 0.22 * Math.sin(t * 2) : -side * 0.35 * arch + 0.21 * Math.cos(t * 4),
    )
    wings.forEach(
      (w, i) =>
        (w.rotation.y =
          (i ? 1 : -1) * (nectar ? 0.68 + 0.39 * Math.sin(t * 4) : 0.16 + 0.98 * Math.sin(t * 32))),
    )
    let jump = false
    if ((phase === 'fly' || (phase === 'nectar' && age > 1)) && canPlay && ready <= 0) {
      const low = v(origin.x + (Math.random() > 0.5 ? 1 : -1) * 0.47, 1.93, origin.z + 1.59)
      next('swoop', low, Math.max(1.42, insect.position.distanceTo(low) / 3.2), 0.82)
    } else if (f >= 1) {
      if (phase === 'fly') next('nectar', to, 1.6 + Math.random() * 1.9, 0)
      else if (phase === 'swoop') {
        jump = canPlay
        ready = 16 + Math.random() * 13
        next(
          'escape',
          v(origin.x + Math.sign(insect.position.x - origin.x) * 1.79, 3.15, origin.z + 1.45),
          1.48,
          0.08,
        )
      } else fly()
    }
    if (document.body.dataset.butterfly !== phase) document.body.dataset.butterfly = phase
    return jump
  }
  return {
    insect,
    blooms,
    bed,
    update,
    get swooping() {
      return phase === 'swoop'
    },
  }
}
