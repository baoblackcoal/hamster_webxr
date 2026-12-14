import * as T from 'three'

// 设备的瞄准姿态优先。只有关节数据时，使用食指末节方向，
// 确保绘制和点击检测始终走同一条射线。
export function inputRay(frame, input, ref, ray) {
  const pose = input.targetRaySpace && frame.getPose(input.targetRaySpace, ref)
  if (pose) {
    ray.origin.copy(pose.transform.position)
    ray.direction.set(0, 0, -1).applyQuaternion(pose.transform.orientation).normalize()
    return true
  }
  if (!input.hand || !frame.getJointPose) return false
  const joint = (name) => {
    const space = input.hand.get(name)
    return space && frame.getJointPose(space, ref)?.transform.position
  }
  const tip = joint('index-finger-tip')
  const base = joint('index-finger-phalanx-distal') || joint('index-finger-metacarpal')
  if (!tip || !base) return false
  ray.origin.copy(tip)
  ray.direction.subVectors(tip, base)
  if (ray.direction.lengthSq() < 1e-8) return false
  ray.direction.normalize()
  return true
}

// 几何体使用米制空间。深色外缘保留浅色环境中的对比度，内芯负责暗背景。
export function createPointer(scene) {
  const group = new T.Group()
  scene.add(group)
  group.visible = false
  const shaft = new T.CylinderGeometry(1, 1, 1, 12)
  shaft.translate(0, 0.5, 0)
  const sphere = new T.SphereGeometry(1, 16, 12)
  const up = new T.Vector3(0, 1, 0)
  function part(geometry, color, size, order, opacity = 1) {
    const material = new T.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.scale.setScalar(size)
    mesh.renderOrder = order
    group.add(mesh)
    return mesh
  }
  const edge = part(shaft, 0x13375a, 0.00255, 20, 0.79)
  const core = part(shaft, 0x38e5ff, 0.00152, 21)
  const rim = part(sphere, 0x13375a, 0.008, 22)
  const dot = part(sphere, 0x38e5ff, 0.0055, 23)
  const origin = part(sphere, 0xffffff, 0.0036, 24)
  const direction = new T.Vector3()
  group.draw = (ray, distance, hit, start) => {
    group.visible = true
    // 设备可能仍能瞄准，但暂时没有指尖关节姿态。
    start ??= ray.origin
    group.position.copy(start)
    ray.at(distance, direction).sub(start)
    const length = Math.max(0.002, direction.length() - (hit ? 0.002 : 0))
    group.quaternion.setFromUnitVectors(up, direction.normalize())
    edge.scale.y = core.scale.y = length
    rim.position.y = dot.position.y = length
    const color = hit ? 0x20ffab : 0x38e5ff
    core.material.color.set(color)
    dot.material.color.set(color)
    origin.material.color.set(hit ? 0xc2ffdf : 0xffffff)
  }
  return group
}
