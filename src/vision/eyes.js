import * as T from 'three'

const width = 320,
  height = 180
const ray = new T.Vector3()
const base = new T.Vector3()

// 识别瓜子下的珊瑚色圆环。把两眼的像素反投影到地板，保留最近的完整轮廓。
function findFood(frame, camera, position, result) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity,
    n = 0
  for (let y = 0; y < height; y += 2)
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4
      if (
        Math.abs(frame[i] - 250) > 3 ||
        Math.abs(frame[i + 1] - 96) > 3 ||
        Math.abs(frame[i + 2] - 56) > 3
      )
        continue
      ray
        .set(((x + 0.5) * 2) / width - 1, 1 - ((y + 0.5) * 2) / height, 0.5)
        .unproject(camera)
        .sub(camera.position)
      if (ray.y >= 0) continue
      ray.multiplyScalar((0.022 - camera.position.y) / ray.y).add(camera.position)
      if (ray.distanceTo(position) > 4.6) continue
      n++
      minX = Math.min(minX, ray.x)
      maxX = Math.max(maxX, ray.x)
      minZ = Math.min(minZ, ray.z)
      maxZ = Math.max(maxZ, ray.z)
    }
  if (n < 5 || maxX - minX > 0.9 || maxZ - minZ > 0.9 || Math.min(maxX - minX, maxZ - minZ) < 0.42)
    return
  const center = new T.Vector3((maxX + minX) / 2, 0, (maxZ + minZ) / 2)
  if (!result.food || center.distanceTo(position) < result.food.distanceTo(position))
    result.food = center
}

// 相机随眼睛平移、随头转动。只根据图像里的青绿色底边还原地面上的可通行距离。
function scan(frame, camera, position, yaw, result) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  base.copy(camera.position).sub(position)
  for (let x = 2; x < width; x += 4) {
    for (let y = height - 1; y >= 0; y--) {
      const i = 4 * (y * width + x)
      const r = frame[i],
        g = frame[i + 1],
        b = frame[i + 2]
      if (g - r < 65 || b - r < 55 || Math.abs(g - b) > 26) continue
      ray
        .set(((x + 0.5) * 2) / width - 1, 1 - ((y + 0.5) * 2) / height, 0.5)
        .unproject(camera)
        .sub(camera.position)
      if (ray.y >= 0) break
      ray.multiplyScalar(-camera.position.y / ray.y).add(base)
      const ahead = ray.x * sin + ray.z * cos
      const across = ray.x * cos - ray.z * sin
      if (ahead > 0) {
        const d = Math.hypot(ahead, across)
        if (Math.abs(across) < 0.82) result.front = Math.min(result.front, ahead)
        if (Math.abs(across) > 0.28) {
          const side = across > 0 ? 'left' : 'right'
          result[side] = Math.min(result[side], d)
        }
      }
      break
    }
  }
}

export function vision(renderer, scene, pet, garden = false) {
  const backdrop = new T.Color(0x26394b)
  // 透视会话会清空纯色背景，给虚拟眼睛单独绘制渐变。头显本身仍然透视。
  const sky = new T.DataTexture(new Uint8Array([94, 129, 132, 255, 39, 60, 82, 255]), 1, 2)
  sky.colorSpace = T.SRGBColorSpace
  sky.magFilter = T.LinearFilter
  sky.needsUpdate = true
  const pixels = new Uint8Array(width * height * 4)
  const eyes = pet.head
    .getObjectsByProperty('name', 'eye')
    .sort((a, b) => b.position.x - a.position.x)
  const feeds = Array.from(document.querySelectorAll('figure'), (figure, i) => {
    const camera = new T.PerspectiveCamera(73, width / height, garden ? 0.002 : 0.025, 60)
    camera.name = 'eye-view'
    const target = new T.WebGLRenderTarget(width, height)
    target.texture.colorSpace = T.SRGBColorSpace
    const canvas = figure.querySelector('canvas'),
      ctx = canvas.getContext('2d', { alpha: false })
    return {
      canvas,
      camera,
      target,
      ctx,
      label: figure.querySelector('small'),
      frame: ctx.createImageData(width, height),
      eye: eyes[i],
    }
  })
  const sight = { left: Infinity, front: Infinity, right: Infinity }
  function capture(readPixels = true) {
    pet.pivot.updateMatrixWorld(true)
    const previous = renderer.getRenderTarget()
    const shadow = renderer.shadowMap.enabled
    const xr = renderer.xr.enabled
    renderer.xr.enabled = false
    const background = scene.background
    if (garden) scene.background = renderer.xr.isPresenting ? sky : backdrop
    pet.pivot.visible = false
    renderer.shadowMap.enabled = false
    sight.front = sight.left = sight.right = Infinity
    sight.food = null
    try {
      for (const [i, { eye, camera, ctx, frame, target }] of feeds.entries()) {
        eye.getWorldPosition(camera.position)
        pet.head.getWorldQuaternion(camera.quaternion)
        camera.rotateY(Math.PI + (i === 0 ? 0.37 : -0.37))
        camera.rotateX(garden ? -0.48 : -0.27)
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        if (!readPixels) continue
        renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
        for (let y = 0; y < height; y++) {
          const offset = (height - 1 - y) * width * 4
          frame.data.set(pixels.subarray(offset, offset + width * 4), y * width * 4)
        }
        ctx.putImageData(frame, 0, 0)
        if (garden) continue
        scan(frame.data, camera, pet.pivot.position, pet.root.rotation.y, sight)
        findFood(frame.data, camera, pet.pivot.position, sight)
      }
      if (!garden)
        for (const [i, key] of ['left', 'right'].entries()) {
          const d = sight[key]
          feeds[i].label.textContent = d < 1.85 ? '靠近障碍' : d < 2.65 ? '注意前方' : '开阔'
        }
    } finally {
      renderer.xr.enabled = xr
      scene.background = background
      pet.pivot.visible = true
      renderer.shadowMap.enabled = shadow
      renderer.setRenderTarget(previous)
    }
    return sight
  }
  return {
    capture,
    textures: feeds.map(({ target }) => target.texture),
    snapshot: () => feeds.map(({ canvas }) => canvas.toDataURL('image/jpeg', 0.78)),
  }
}
