import { Vector3, Vector4, Matrix4 } from 'three'

// 所有接触点在渲染空间中计算，网页与 MR 自动沿用各自的单位和活动台姿态。
function samples() {
  const points = []
  let count = 0
  return {
    points,
    clear() {
      count = 0
    },
    get length() {
      return count
    },
    add(x, y, z, r, m) {
      const s = (points[count] ??= new Vector4())
      s.set(x, y, z, 1).applyMatrix4(m)
      s.w = r
      count++
    },
  }
}

export function coatSurface({ root, head, face, body, ears, tail, paws }) {
  const hull = samples()
  const middle = new Vector3()
  function update() {
    root.updateWorldMatrix(true, true)
    hull.clear()
    const scale = root.matrixWorld.getMaxScaleOnAxis()
    const size = head.matrixWorld.getMaxScaleOnAxis()
    const at = (part, x, y, z, r) => hull.add(x, y, z, r, part.matrixWorld)
    at(head, 0, 0.068, 0, 0.609 * size)
    at(head, 0, -0.006, 0.56, 0.164 * size)
    for (let i = 0; i < 2; i++) {
      const side = 2 * i - 1
      const fill = face.morphTargetInfluences[i]
      at(
        head,
        side * (0.286 + 0.24 * fill),
        -0.127 - 0.15 * fill,
        0.116,
        (0.389 + 0.163 * fill) * size,
      )
      at(ears[i], 0, 0, 0, 0.237 * size)
      at(paws[i], 0, 0, 0, 0.132 * scale)
    }
    const r = (body.scale.x + 0.034) * scale
    at(body, 0, -0.135, 0, r)
    middle.copy(hull.points[0]).lerp(hull.points[hull.length - 1], 0.36)
    at(body, 0, 0.24, 0, r * 0.932)
    at(body, 0, -0.13, -0.55, 0.367 * scale)
    at(tail, 0, 0, 0, 0.118 * scale)
  }
  function near(point, margin) {
    for (let i = 0; i < hull.length; i++) {
      const c = hull.points[i]
      if (point.distanceToSquared(c) < (c.w + margin) ** 2) return true
    }
    return false
  }
  return { update, near, hull, middle }
}

// 掌面用多排球，手指用一串紧密相接的小球。保留指节和捏合间距，整只虚拟手
// 沿接触法线退出重叠区。真实追踪坐标不回写，避免给松手、菜单与掌心识别引入抖动。
export function handSurface() {
  const hand = samples()
  const axis = new Vector3(),
    center = new Vector3()
  const matrix = new Matrix4()
  let locked = false
  function ellipsoid(m, bone = false) {
    const e = m.elements
    const x = Math.hypot(e[0], e[1], e[2])
    const y = Math.hypot(e[4], e[5], e[6]) * (bone ? 0.5 : 1)
    const z = Math.hypot(e[8], e[9], e[10])
    const r = Math.min(x, y, z)
    if (r < 1e-7) return
    const a = x > r * 1.48 ? Math.min(5, Math.ceil(x / r)) : 0
    const b = y > r * 1.48 ? Math.min(5, Math.ceil(y / r)) : 0
    const c = z > r * 1.48 ? Math.min(5, Math.ceil(z / r)) : 0
    const radius = Math.max(a ? 0 : x, b ? 0 : y, c ? 0 : z, r) * 1.04
    for (let i = -a; i <= a; i++)
      for (let j = -b; j <= b; j++)
        for (let k = -c; k <= c; k++) {
          const u = i / (a || 1),
            v = j / (b || 1),
            w = k / (c || 1)
          if (u * u + v * v + w * w > 1.05) continue
          const dist = bone ? 0 : Math.max(0, 1 - u * u - v * v - w * w)
          const rr = bone ? radius : radius * (0.6 + 0.4 * Math.sqrt(dist))
          hand.add(
            u * (1 - (0.55 * r) / x),
            v * (bone ? 0.5 : 1 - (0.55 * r) / y),
            w * (1 - (0.55 * r) / z),
            rr,
            m,
          )
        }
  }
  function instances(mesh, bone = false) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      ellipsoid(matrix.premultiply(mesh.matrixWorld), bone)
    }
  }
  // 在固定退出方向上，求两组球的相交区间。只跳过当前重叠的区间，
  // 避免指尖碰到前爪时跳到头顶。下一帧继续沿首次进入的一面滑动。
  function push(surface, anchor, forced) {
    const hull = surface.hull
    if (forced) axis.copy(forced)
    else if (!locked) {
      axis.subVectors(anchor, surface.middle).normalize()
      if (axis.lengthSq() < 0.5) axis.set(0, 1, 0)
    }
    let d = 0
    for (let pass = 0; pass < 12; pass++) {
      const before = d
      for (let i = 0; i < hand.length; i++) {
        const q = hand.points[i]
        for (let j = 0; j < hull.length; j++) {
          const p = hull.points[j],
            r = q.w + p.w
          const x = q.x - p.x + d * axis.x,
            y = q.y - p.y + d * axis.y,
            z = q.z - p.z + d * axis.z
          const overlap = r * r - x * x - y * y - z * z
          if (overlap <= 1e-12) continue
          const along = x * axis.x + y * axis.y + z * axis.z
          d += Math.sqrt(along * along + overlap) - along + r * 0.002
        }
      }
      if (d === before) break
    }
    locked = d > 0 && !forced
    return center.copy(axis).multiplyScalar(d)
  }
  return {
    clear: hand.clear,
    ellipsoid,
    instances,
    push,
    reset() {
      locked = false
    },
  }
}
