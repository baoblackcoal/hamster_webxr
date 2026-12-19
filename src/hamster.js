import { coatSurface } from './contact'
import { forepaw, hindpaw } from './paws'
import { serving } from './food'
import * as T from 'three'
import { group, ball, line, box, shadow, sides, PI } from './shapes'
import { coat, earShell, brightEye, cowlick } from './mochi'
const coffee = 0x552927
// 以 C 组空囊站姿定头身比，五官、耳朵、颊囊及口部接触点共用头部坐标系。
export function hamster(parent) {
  const garden = document.body.classList.contains('garden')
  const headSize = garden ? 0.91 : 0.78
  const pivot = group(parent),
    ground = shadow(pivot, 0, 0.014, 0, 1.88, 1.38, 0.56)
  const root = group(pivot),
    body = coat(root, 'body', 0, 0.72, -0.09, 0.51, 0.71, 0.51)
  const head = group(root, 0, 1.25, 0.13)
  const face = coat(head, 'head', 0, 0, 0, 1, 1, 1)
  const tuft = cowlick(head)
  const ears = [],
    eyes = [],
    brows = [],
    smiles = [],
    closed = [],
    feet = [],
    paws = [],
    whiskers = [],
    arms = []
  const tail = coat(root, 'tail', 0, 0, 0, 0.098, 0.1, 0.096)
  for (const j of sides) {
    ears.push(earShell(head, j))
    eyes.push(brightEye(head, j))
    const arc = line(
      head,
      coffee,
      0.011,
      [j * 0.198, 0.137, 0.531],
      [j * 0.284, 0.189, 0.514],
      [j * 0.379, 0.139, 0.437],
    )
    closed.push(arc)
    const brow = line(
      head,
      coffee,
      0.02,
      [j * 0.17, 0.249, 0.522],
      [j * 0.256, 0.29, 0.483],
      [j * 0.377, 0.337, 0.382],
    )
    brow.name = 'angry-brow'
    brows.push(brow)
    smiles.push(
      line(
        head,
        0x975240,
        0.005,
        [0, 0.025, 0.647],
        [j * 0.022, -0.036, 0.65],
        [j * 0.073, -0.081, 0.642],
        [j * 0.116, -0.068, 0.647],
      ),
    )
    for (let n = 0; n < 3; n++) {
      const whisker = line(
        head,
        0xffeed7,
        0.0025,
        [j * 0.141, 0.002 + n * 0.014, 0.628],
        [j * 0.44, 0.038 + n * 0.037, 0.594],
        [j * (0.737 + 0.048 * (n % 2)), 0.018 + n * 0.078, 0.45],
      )
      whiskers.push(whisker)
      whisker.castShadow = false
    }
    feet.push(hindpaw(root, j))
    paws.push(forepaw(root, j))
    arms.push(coat(root, 'arm', 0, 0, 0, 0.125, 0.21, 0.129))
  }
  const frown = line(
    head,
    coffee,
    0.011,
    [-0.09, -0.099, 0.634],
    [0, -0.055, 0.648],
    [0.09, -0.099, 0.634],
  )
  const nose = group(head, 0, 0.055, 0.66)
  const noseTip = ball(nose, 0xff9587, 0, 0, 0, 0.059, 0.042, 0.034)
  noseTip.geometry = noseTip.geometry.clone()
  const np = noseTip.geometry.attributes.position
  for (let i = 0; i < np.count; i++) np.setX(i, np.getX(i) * (1 + 0.36 * np.getY(i)))
  noseTip.geometry.computeVertexNormals()
  for (const j of sides) ball(nose, 0xc96062, j * 0.025, -0.01, 0.029, 0.007, 0.004, 0.002)
  ball(nose, 0xffd6ca, -0.015, 0.014, 0.031, 0.014, 0.006, 0.004)
  const mouth = ball(head, 0x6f301d, 0, -0.102, 0.62, 0.082, 0.056, 0.021)
  ball(mouth, 0xf4836f, 0, -0.54, 0.68, 0.56, 0.35, 0.28)
  const teeth = group(head)
  teeth.name = 'warning-teeth'
  for (const j of sides) box(teeth, 0xfff0cf, 0.028 * j, 0, 0, 0.051, 0.071, 0.034, 0.012)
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
      lookout = 0,
      dig = 0,
      angry = 0,
      wink = 0,
      ears: earFlick = 0,
      salute = 0,
      sway = 0,
      cover = 0,
      clap = 0,
      scratch = 0,
      swipe = 0,
      snap = 0,
      lunge = 0,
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
      cheeks = [0, 0],
      press = 0,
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
    // 趴卧时按较鼓的一侧留出空间，前爪和胡须各自跟随所在侧。
    const pouch = Math.max(...cheeks)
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
    body.scale.y =
      0.71 + 0.014 * breath + 0.087 * stretch - 0.18 * low - 0.12 * sleep + 0.052 * lookout
    body.scale.z = 0.51 + 0.23 * low
    if (garden) {
      body.scale.x = 0.569 + 0.04 * sleep
      body.scale.y -= 0.057
      body.scale.z += 0.037
    }
    body.position.y = body.scale.y + 0.04 + 0.264 * lookout
    body.position.z = -0.09 - 0.17 * low + 0.126 * lookout
    tail.position.set(
      0,
      body.position.y - 0.44 * body.scale.y,
      body.position.z - 0.94 * body.scale.z,
    )
    head.position.set(
      0,
      1.38 +
        0.39 * lookout +
        0.15 * stretch +
        0.018 * breath -
        0.555 * low -
        0.44 * sleep -
        0.048 * joy +
        0.022 * wave * (bite + sniff),
      0.137 + 0.36 * low - 0.05 * lookout + 0.123 * lunge,
    )
    if (garden) {
      head.position.y -= 0.078 * (1 - low) * (1 - sleep) + 0.23 * sleep
      head.position.z += 0.082 * sleep
    }
    head.rotation.set(
      gaze + 0.27 * low + 0.42 * sniff + 0.12 * wash - 0.144 * joy + 0.21 * sleep + 0.024 * breath,
      turn,
      tilt + 0.034 * Math.sin(t * 1.9) + 0.112 * joy + (0.32 - 0.215 * pouch) * sleep,
    )
    // 满囊会改变下颌最低点。趴下时顺着掌面压扁软组织，并留出前爪的位置。
    const size = headSize * (1 - (garden ? 0.12 : 0) * sleep)
    head.scale.set(size, size * (1 - 0.13 * sleep * pouch), size)
    if (low > 0 || sleep > 0) {
      const up = new T.Vector3(0, 1, 0).applyQuaternion(head.quaternion.clone().invert())
      up.multiply(head.scale)
      const bound =
        0.55 * Math.abs(up.x) +
        0.287 * up.y -
        0.141 * up.z +
        Math.hypot(0.494 * up.x, 0.5 * up.y, 0.587 * up.z)
      head.position.y = Math.max(
        head.position.y,
        0.03 + T.MathUtils.lerp(0.51 * size, bound, pouch),
      )
    }
    tuft.rotation.z = -0.075 + 0.06 * Math.sin(t * 3) + 0.17 * bounce + 0.15 * jump
    tuft.rotation.x = 0.11 * Math.sin(t * 2.3) + 0.145 * sniff
    nose.position.y = 0.057 + 0.006 * Math.sin(t * 22)
    frown.visible = !!angry && bite < 0.2 && snap < 0.09
    mouth.visible =
      snap >= 0.09 || (bite > 0.1 && press < 0.36) || (!garden && joy > 0.3) || yawn > 0.12
    mouth.scale.y = 0.038 + 0.038 * (0.5 + 0.5 * wave) + 0.082 * yawn
    if (scratch) mouth.scale.y = 0.018 + 0.112 * snap
    mouth.scale.x = 0.082 + 0.043 * snap
    mouth.position.y = -0.105 - 0.062 * yawn - 0.038 * snap
    mouth.position.z = 0.62 + 0.037 * scratch
    teeth.visible = snap > 0.22
    teeth.position.set(0, -0.093 + 0.03 * snap, 0.682)
    food.show(foodSize > 0 ? kind : null)
    food.rotation.x = kind === 'water' ? -0.5 * bite : 0
    food.scale.setScalar(foodSize)
    if (kind === 'feed') food.scale.x *= 0.84
    food.position.set(
      0,
      head.position.y +
        mouth.position.y * head.scale.y -
        (kind === 'water' ? 0.12 : 0.23) +
        0.012 * wave +
        0.124 * (1 - foodSize),
      head.position.z +
        mouth.position.z * headSize +
        (kind === 'water' ? 0.23 : 0.04) -
        0.201 * low,
    )
    if (tuck) {
      // 以当前嘴角为终点，包含低头和歪头的旋转。瓜子缩入嘴里后再用爪子揉腮。
      const lip = mouth.position.clone()
      lip.x += Math.sign(tuck) * 0.055
      lip.z -= 0.028
      lip.multiply(head.scale).applyQuaternion(head.quaternion).add(head.position)
      food.position.lerp(lip, Math.abs(tuck))
    }
    food.rotation.z = 0.08 * wave - 0.27 * tuck
    const shut =
      (lookout < 0.5 && Math.sin(t * 1.65) > 0.996) ||
      sleep > 0.32 ||
      wash > 0.6 ||
      joy > 0.44 ||
      yawn > 0.62
    for (let i = 0; i < 2; i++) {
      let j = i * 2 - 1
      brows[i].visible = !!angry && !shut
      smiles[i].visible = !frown.visible && !mouth.visible
      eyes[i].scale.y = (garden ? 0.746 : 0.66) - angry * 0.19
      eyes[i].rotation.z = j * (0.196 + angry * 0.29)

      const closedEye = shut || (wink > 0.45 && i === 0)
      eyes[i].visible = !closedEye
      closed[i].visible = closedEye
      ears[i].rotation.z =
        j *
        (-0.38 +
          0.17 * lookout -
          0.42 * sleep -
          0.52 * angry +
          0.085 * Math.sin(t * 4 + i) +
          0.22 * Math.max(0, Math.sin(t * 2.7 + i * 3)) ** 18)
      const swell = Math.min(1, cheeks[i] + 0.064 * angry)
      face.swell(i, swell)
      for (let w = 0; w < 3; w++) {
        const whisker = whiskers[i * 3 + w]
        whisker.scale.x = 1 + 0.335 * swell
        whisker.position.set(0, -0.006 * swell, 0.08 * swell)
        whisker.rotation.z = j * 0.023 * Math.sin(t * 20 + w) * (0.25 + sniff + bite)
      }
      const foot = feet[i]
      foot.rise(lookout)
      foot.position.x = j * 0.282
      foot.position.z = 0.177 - 0.82 * low + j * 0.196 * step * walk - 0.23 * jump
      foot.position.y = 0.071 + 0.121 * Math.max(0, j * Math.cos(stride)) * walk + 0.074 * jump
      foot.rotation.x = -0.33 * jump + 0.18 * walk * Math.max(0, j * step)
      const paw = paws[i]
      const py =
        0.735 +
        0.023 * breath -
        0.626 * low +
        0.08 * dig * wave +
        wash * (0.54 + 0.187 * Math.sin(t * 9)) +
        0.27 * stretch +
        0.09 * feel * Math.sin(t * 8 + j) +
        0.09 * jump +
        0.9 * catchFly
      paw.position.set(
        j *
          (0.232 -
            0.066 * swell -
            0.032 * sleep +
            0.13 * stretch +
            0.049 * wash +
            0.057 * low -
            0.14 * catchFly),
        py -
          (garden ? 0.314 : 0.219) * sleep -
          0.121 * swell * (1 - low) * (1 - wash) * (1 - sleep) +
          0.11 * Math.max(0, -j * Math.cos(stride)) * walk,
        0.515 -
          (garden ? 0.085 * sleep : 0) +
          0.394 * low +
          0.133 * swell +
          0.125 * sleep +
          0.215 * dig * Math.max(0, wave) +
          0.189 * wash -
          j * step * 0.154 * walk +
          0.22 * jump,
      )
      if (garden && sleep) {
        paw.position.z -= 0.25 * sleep
        paw.position.x *= 1 - 0.25 * sleep
      }
      const grasp =
        kind === 'feed' ? 0.084 : kind === 'water' ? 0.204 : kind === 'cabbage' ? 0.162 : 0.121
      paw.position.lerp(
        new T.Vector3(
          food.position.x + j * (0.067 + grasp * foodSize),
          food.position.y - (kind === 'water' ? 0.02 : 0.049) + 0.007 * Math.sin(t * 13 + j),
          food.position.z - 0.019 + (kind === 'water' ? 0.077 : 0),
        ),
        bite,
      )
      if (press) {
        const sameSide = tuck * j > 0
        const reach = (sameSide ? 0.29 + 0.25 * swell : 0.157) * headSize
        paw.position.lerp(
          new T.Vector3(
            j * reach,
            head.position.y - headSize * (sameSide ? 0.24 : 0.46),
            head.position.z + headSize * (sameSide ? 0.68 + 0.074 * swell : 0.61),
          ),
          press * bite,
        )
      }
      const grip = Math.max(bite, lookout)
      if (lookout) {
        // 两爪相向，随呼吸轻微起伏，给装满的颊囊留出空间。
        paw.position.lerp(
          new T.Vector3(j * 0.081, 1.292 + 0.019 * breath - 0.19 * pouch, 0.535),
          lookout,
        )
      }
      if (cover)
        paw.position.lerp(
          new T.Vector3(j * 0.26, head.position.y + 0.04, head.position.z + 0.54),
          cover,
        )
      if (clap) paw.position.lerp(new T.Vector3(j * 0.081, 0.84, 0.56), clap)
      if (i === 0 && salute) paw.position.lerp(new T.Vector3(-0.6 + sway * 0.133, 1.2, 0.5), salute)

      paw.rotation.z = j * (1 - grip) * (1.12 + 0.39 * low - 0.96 * wash)
      paw.rotation.x = 0.38 * (1 - Math.max(grip, wash, catchFly, low))
      if (scratch) {
        const phase = swipe + i * PI
        const reach = (1 + Math.cos(phase)) * 0.5
        const raise = -Math.sin(phase)
        paw.position.lerp(
          new T.Vector3(
            j * (0.33 - 0.16 * reach + 0.073 * raise),
            0.65 + 0.24 * raise + 0.1 * reach,
            0.59 + 0.45 * reach + 0.08 * lunge,
          ),
          scratch,
        )
        paw.rotation.x -= scratch * (0.53 + 0.71 * raise)
        paw.rotation.z += j * scratch * (0.24 + 0.47 * reach)
      }
      paw.grip(grip, scratch ? swipe + i * PI : lookout ? 0.3 : t * 15)
      const start = new T.Vector3(
        j * (0.317 - 0.05 * bite + 0.021 * lookout),
        0.976 - 0.425 * low - 0.25 * sleep + 0.155 * lookout,
        0.183 + 0.099 * lookout,
      )
      const arm = arms[i]
      arm.position.copy(start).lerp(paw.position, 0.439)
      arm.position.x += j * 0.04 * bite
      arm.position.y -= 0.057 * bite + 0.107 * swell * (1 - grip) * (1 - sleep) * (1 - low)
      arm.position.z += 0.042 * bite - 0.048 * sleep
      arm.scale.y = start.distanceTo(paw.position) * 0.54
      arm.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        paw.position.clone().sub(start).normalize(),
      )
    }
  }
  const surface = coatSurface({ root, head, body, ears, paws, face, tail })
  return { pivot, root, head, pose, ground, mouth, surface }
}
