import { handSurface } from './contact'
import * as T from 'three'
import { add, v } from './shapes.js'

const fingers = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
const chains = fingers.map((name, i) =>
  [
    'metacarpal',
    'phalanx-proximal',
    ...(i ? ['phalanx-intermediate'] : []),
    'phalanx-distal',
    'tip',
  ].map((bone) => name + '-' + bone),
)
const names = ['wrist', ...chains.flat()]
const radii = [0.011, 0.009, 0.0094, 0.0086, 0.0074]
const up = v(0, 1, 0)
const skin = 0xffc49b,
  cuff = 0x77c9ae,
  nail = 0xffddc2
const sphere = new T.SphereGeometry(1, 16, 12)
const tube = new T.CylinderGeometry(1, 1, 1, 14)
const surface = new T.MeshStandardMaterial({ roughness: 0.83 })
const scratch = new T.Object3D(),
  tint = new T.Color()
const axis = v(),
  center = v(),
  across = v(),
  forward = v(),
  normal = v(),
  offset = v()
const basis = new T.Matrix4(),
  palmRotation = new T.Quaternion()
function batch(parent, geometry, count) {
  const parts = add(parent, new T.InstancedMesh(geometry, surface, count))
  parts.frustumCulled = false
  parts.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return parts
}
function part(parts, pos, x, y, z, color, rotation) {
  scratch.position.copy(pos)
  scratch.scale.set(x, y, z)
  if (rotation) scratch.quaternion.copy(rotation)
  else scratch.quaternion.identity()
  scratch.updateMatrix()
  parts.setMatrixAt(parts.count, scratch.matrix)
  parts.setColorAt(parts.count++, tint.set(color))
}

// 两批几何体绘制指节、指腹、掌心和袖口。所有尺寸均为米。
export function createHand(scene) {
  const root = add(scene, new T.Group())
  root.visible = false
  const bulbs = batch(root, sphere, 64),
    bones = batch(root, tube, 28)
  const positions = Object.fromEntries(names.map((key) => [key, v()]))
  const joints = {}
  const palm = v(),
    pin = v()
  const marker = add(
    root,
    new T.Mesh(
      new T.TorusGeometry(0.012, 0.0015, 8, 32),
      new T.MeshBasicMaterial({
        color: 0x28ffbb,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    ),
  )
  marker.renderOrder = 28
  const contact = handSurface()
  const below = v(0, -1, 0)
  function protect(surface, support) {
    if (!root.visible) {
      contact.reset()
      return
    }
    // 用掌根确定来向。校正包括手指、指甲、腕和袖口，不改变关节原始输入。
    root.updateWorldMatrix(true, true)
    contact.clear()
    contact.instances(bulbs)
    contact.instances(bones, true)
    const delta = contact.push(surface, palm, support ? below : null)
    root.position.add(delta)
    if (delta.lengthSq() > 0) marker.visible = false
    root.updateMatrixWorld(true)
  }
  const state = {
    protect,
    root,
    joints,
    palm,
    pin,
    marker,
    tracked: false,
    gap: Infinity,
    palmUp: 0,
    extended: 0,
    update,
  }
  function segment(a, b, r) {
    axis.subVectors(b, a)
    const length = axis.length()
    if (length < 0.0001 || length > 0.135) return
    scratch.quaternion.setFromUnitVectors(up, axis.divideScalar(length))
    part(bones, center.copy(a).lerp(b, 0.5), r, length, r, skin, scratch.quaternion)
  }

  // 只有手柄时显示握持姿态，用扳机驱动食指。这一姿态不参与手势识别。
  function controller(input, pose) {
    if (!pose || input.targetRayMode !== 'tracked-pointer') return
    const side = input.handedness === 'left' ? -1 : 1
    root.visible = true
    root.position.copy(pose.transform.position)
    root.quaternion.copy(pose.transform.orientation)
    palm
      .set(0.014 * side, -0.043, 0.032)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    pin
      .set(-0.012 * side, -0.039, -0.045)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    bulbs.count = bones.count = 0
    const pull = input.gamepad?.buttons?.[0]?.value || 0
    const at = (x, y, z) => offset.set(x * side, y, z)
    part(bulbs, at(0.014, -0.043, 0.048), 0.042, 0.024, 0.054, skin)
    part(bulbs, at(0.018, -0.05, 0.094), 0.041, 0.028, 0.029, cuff)
    part(bulbs, at(0.018, -0.047, 0.081), 0.04, 0.026, 0.011, 0xa0e0c3)
    part(bulbs, at(-0.019, -0.029, 0.03), 0.014, 0.014, 0.038, skin)
    for (let i = 0; i < 4; i++) {
      const x = -0.012 + i * 0.017
      part(bulbs, at(x, -0.042, 0.012), 0.0105, 0.013, 0.026, skin)
      if (i === 0) {
        part(bulbs, at(x, -0.039 - pull * 0.012, -0.025 + pull * 0.018), 0.009, 0.011, 0.026, skin)
        part(bulbs, at(x, -0.03 - pull * 0.012, -0.042 + pull * 0.018), 0.006, 0.003, 0.008, nail)
      } else {
        part(bulbs, at(x, -0.059, 0.001), 0.009, 0.019, 0.009, skin)
      }
    }
    bulbs.instanceMatrix.needsUpdate = bulbs.instanceColor.needsUpdate = true
  }
  function update(frame, input, ref) {
    root.visible = marker.visible = state.tracked = false
    state.gap = Infinity
    state.palmUp = state.extended = 0
    const hand = input.hand
    if (!hand || !frame.getJointPose) {
      joints['index-finger-tip'] = null
      controller(input, input.targetRaySpace && frame.getPose(input.targetRaySpace, ref))
      return
    }
    root.position.set(0, 0, 0)
    root.quaternion.identity()
    for (const name of names) {
      const space = hand.get(name)
      const pose = space && frame.getJointPose(space, ref)
      joints[name] = pose ? positions[name].copy(pose.transform.position) : null
    }
    const thumb = joints['thumb-tip'],
      tip = joints['index-finger-tip']
    if (thumb && tip) {
      state.gap = thumb.distanceTo(tip)
      pin.copy(thumb).lerp(tip, 0.5)
      marker.position.copy(pin)
    }
    bulbs.count = bones.count = 0
    const wrist = joints.wrist,
      index = joints[chains[1][1]],
      pinky = joints[chains[4][1]]
    if (wrist && index && pinky) {
      center.copy(index).lerp(pinky, 0.5)
      palm.copy(wrist).lerp(center, 0.57)
      const width = T.MathUtils.clamp(index.distanceTo(pinky) + 0.019, 0.058, 0.104)
      const length = T.MathUtils.clamp(wrist.distanceTo(center), 0.054, 0.12)
      forward.subVectors(center, wrist).normalize()
      across.subVectors(index, pinky).normalize()
      normal.crossVectors(across, forward).normalize()
      // 食指侧与小指侧在左右手中互为镜像。Y 分量相对于 XR 空间的竖直方向。
      state.palmUp =
        normal.y * (input.handedness === 'right' ? 1 : input.handedness === 'left' ? -1 : 0)
      for (let i = 1; i < chains.length; i++) {
        const base = joints[chains[i][1]],
          end = joints[chains[i].at(-1)]
        if (base && end && offset.subVectors(end, base).dot(forward) > length * 0.33)
          state.extended++
      }
      across.crossVectors(forward, normal)
      basis.makeBasis(across, forward, normal)
      palmRotation.setFromRotationMatrix(basis)
      part(bulbs, palm, width * 0.553, length * 0.62, 0.0175, skin, palmRotation)
      part(
        bulbs,
        offset.copy(wrist).lerp(center, 0.785),
        width * 0.534,
        length * 0.364,
        0.0142,
        skin,
        palmRotation,
      )
      part(
        bulbs,
        offset.copy(wrist).lerp(index, 0.45),
        0.023,
        length * 0.437,
        0.02,
        skin,
        palmRotation,
      )
      part(bulbs, wrist, width * 0.405, 0.031, 0.02, skin, palmRotation)
      part(
        bulbs,
        offset.copy(wrist).addScaledVector(forward, -0.033),
        width * 0.488,
        0.033,
        0.027,
        cuff,
        palmRotation,
      )
      part(
        bulbs,
        offset.copy(wrist).addScaledVector(forward, -0.016),
        width * 0.467,
        0.012,
        0.026,
        0xa0e0c3,
        palmRotation,
      )
      state.tracked = true
    }
    for (let i = 0; i < chains.length; i++) {
      const chain = chains[i]
      for (let k = 0; k < chain.length; k++) {
        const p = joints[chain[k]]
        if (!p) continue
        const end = k === chain.length - 1
        const r = radii[i] * (end ? 0.84 : k <= 1 ? 1.12 : 1)
        const previous = joints[chain[k - 1]]
        if (previous) segment(previous, p, r)
        if (k > 0 || !state.tracked || !i) part(bulbs, p, r, r, r, end ? 0xffb996 : skin)
        if (end && previous && state.tracked) {
          const side = input.handedness === 'left' ? 1 : -1
          const nailPos = offset
            .copy(p)
            .lerp(previous, 0.32)
            .addScaledVector(normal, side * r * 0.83)
          part(bulbs, nailPos, r * 0.62, r * 0.68, r * 0.24, nail, palmRotation)
        }
      }
    }
    root.visible = bulbs.count > 0
    for (const parts of [bulbs, bones]) {
      parts.instanceMatrix.needsUpdate = true
      if (parts.instanceColor) parts.instanceColor.needsUpdate = true
    }
  }
  return state
}
