import * as T from 'three'
import { $ } from '../ui'

// 观察者可单独环顾。栗子交给模型的左右眼方向始终跟着头部，不受拖拽影响。
export function firstPerson(renderer, scene, pet) {
  const camera = new T.PerspectiveCamera(82, 1, 0.025, 100)
  camera.name = 'hamster-view'
  const eyes = pet.head.getObjectsByProperty('name', 'eye')
  const right = new T.Vector3(),
    forward = new T.Vector3()
  const desired = new T.Quaternion(),
    orientation = new T.Euler(0, 0, 0, 'YXZ')
  const button = $('perspective')
  const clamp = T.MathUtils.clamp
  let active = false,
    fresh = true,
    pan = 0,
    tilt = 0,
    zoom = 1
  function reset() {
    pan = tilt = 0
    zoom = 1
    fresh = true
  }
  function toggle(on) {
    active = on
    reset()
    button.setAttribute('aria-pressed', String(on))
    button.querySelector('span').textContent = on ? '第三视角' : '第一视角'
    button.title = on ? '回到原来的镜头' : '从栗子的眼睛看花园'
    document.body.dataset.view = on ? 'first' : 'third'
  }
  toggle(false)
  button.onclick = () => toggle(!active)
  renderer.xr.addEventListener('sessionstart', () => toggle(false))
  function draw(dt, aspect) {
    const fov = clamp(94 - (aspect - 1) * 20, 76, 108)
    if (camera.aspect !== aspect || camera.fov !== fov || camera.zoom !== zoom) {
      Object.assign(camera, { aspect, fov, zoom })
      camera.updateProjectionMatrix()
    }
    eyes[0].getWorldPosition(camera.position)
    camera.position.lerp(eyes[1].getWorldPosition(right), 0.5)
    pet.head.getWorldDirection(forward)
    // 保持地平线稳定，过滤嗅探时的高频晃动。
    orientation.y = Math.atan2(-forward.x, -forward.z) + pan
    orientation.x = clamp(Math.asin(clamp(forward.y, -1, 1)) - 0.39 + tilt, -1.34, 1.1)
    desired.setFromEuler(orientation)
    camera.quaternion.slerp(desired, fresh ? 1 : 1 - Math.exp(-dt * 13))
    fresh = false
    const visible = pet.head.visible
    pet.head.visible = false
    try {
      renderer.render(scene, camera)
    } finally {
      pet.head.visible = visible
    }
  }
  return {
    camera,
    draw,
    reset,
    toggle,
    get active() {
      return active
    },
    look(dx, dy) {
      const scale = 3.2 / Math.max(360, innerHeight) / zoom
      pan += dx * scale
      tilt = clamp(tilt + dy * scale, -1, 1.3)
    },
    scale(factor) {
      zoom = clamp(zoom * factor, 0.85, 1.65)
    },
  }
}
