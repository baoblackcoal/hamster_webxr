import * as T from 'three'
import { group, texture, add, v } from './shapes'
import { audio } from './audio'
import { foods } from './food'

const layout = [
  ['feed', 'carrot', 'cabbage'],
  ['water', 'pet', 'sleep'],
  ['hold', 'wheel', 'music'],
  ['sound', 'reposition', 'end'],
]
const titles = {
  ...foods,
  pet: '摸摸',
  sleep: '哄睡',
  hold: '捧起',
  wheel: '跑轮',
  music: '音乐',
  sound: '音效',
  reposition: '移位',
  end: '退出',
}
export function xrMenu(scene) {
  const panel = group(scene)
  panel.name = 'care-panel'
  panel.visible = false
  function plane(w, h, map, order) {
    const mesh = add(
      panel,
      new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      ),
    )
    mesh.renderOrder = order
    return mesh
  }
  const bg = plane(
    0.298,
    0.254,
    texture(768, 656, (c, w, h) => {
      c.fillStyle = '#74442d'
      c.beginPath()
      c.roundRect(0, 0, w, h, 55)
      c.fill()
      c.strokeStyle = '#ffc787'
      c.lineWidth = 6
      c.beginPath()
      c.roundRect(6, 6, w - 12, h - 12, 50)
      c.stroke()
      c.fillStyle = '#fff3d2'
      c.font = 'bold 43px sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('栗子的照护站', w / 2, 64)
      for (const x of [130, w - 130]) {
        c.fillStyle = '#ffc675'
        c.beginPath()
        c.arc(x, 64, 10, 0, 2 * Math.PI)
        c.fill()
      }
    }),
    13,
  )
  const maps = new Map()
  function label(text) {
    if (!maps.has(text))
      maps.set(
        text,
        texture(256, 124, (c, w, h) => {
          c.fillStyle = '#fff6df'
          c.beginPath()
          c.roundRect(0, 0, w, h, 36)
          c.fill()
          c.font = 'bold 51px sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillStyle = '#542e1d'
          c.fillText(text, w / 2, h * 0.534, w * 0.93)
        }),
      )
    return maps.get(text)
  }
  const controls = layout.flatMap((row, j) =>
    row.map((id, i) => {
      const b = plane(0.088, 0.043, label(titles[id]), 14)
      b.position.set((i - 1) * 0.094, 0.059 - j * 0.049, 0.001)
      b.name = id
      return b
    }),
  )
  const tip = v()
  function touch(point, previous) {
    if (!point) return
    panel.worldToLocal(tip.copy(point))
    return controls.find(
      (b) =>
        Math.abs(tip.x - b.position.x) < 0.045 &&
        Math.abs(tip.y - b.position.y) < 0.0225 &&
        Math.abs(tip.z) < (previous === b.name ? 0.032 : 0.013),
    )?.name
  }
  function update(viewer, state) {
    // 按头显可见范围布局，让面板留在左上方，保持在可触及的距离。
    const projection = viewer.views[0].projectionMatrix
    const scale = Math.min(1, 1.02 / projection[0], 1.32 / projection[5])
    panel.scale.setScalar(scale)
    panel.quaternion.copy(viewer.transform.orientation)
    panel.position
      .set(-0.313 * scale, 0.214 * scale, -0.57)
      .applyQuaternion(panel.quaternion)
      .add(viewer.transform.position)
    panel.updateMatrixWorld(true)
    for (const b of controls) {
      const id = b.name
      const enabled = id === 'sound' || id === 'music'
      const active = enabled
        ? audio[id]
        : id === 'sleep'
          ? state.mode === 'sleep' || state.care === 'sleep'
          : id === state.mode && id !== 'feed'
      const text = enabled
        ? titles[id] + (active ? '开' : '关')
        : active
          ? { hold: '放下', wheel: '回来', sleep: '唤醒' }[id]
          : null
      b.material.map = label(text || titles[id])
      b.material.color.set(active ? 0xffce82 : 0xffffff)
    }
  }
  function point(ray, beam, start) {
    const hit = ray.intersectObjects([...controls, bg], false)[0]
    if (!hit) return
    beam?.draw(ray.ray, hit.distance, true, start)
    return hit.object.name || undefined
  }
  function highlight(action, pressed) {
    controls.find((b) => b.name === action)?.material.color.set(pressed ? 0xffbe60 : 0x92eed8)
  }
  return { panel, update, point, touch, highlight }
}
