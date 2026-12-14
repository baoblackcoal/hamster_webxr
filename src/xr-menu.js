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
      c.fillText('⠿  捏住移动  ⠿', w / 2, 64)
      for (const x of [130, w - 130]) {
        c.fillStyle = '#ffc675'
        c.beginPath()
        c.arc(x, 64, 10, 0, 2 * Math.PI)
        c.fill()
      }
    }),
    13,
  )
  const grip = group(panel, 0, 0.102, 0)
  grip.name = 'panel-grip'
  let anchored = false,
    drag = null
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
  function anchor(viewer) {
    // 只在初次放置时使用头显姿态，后续完全保留参考空间中的变换。
    anchored = true
    const projection = viewer.views[0].projectionMatrix
    const scale = Math.min(1, 1.02 / projection[0], 1.32 / projection[5])
    panel.scale.setScalar(scale)
    panel.quaternion.copy(viewer.transform.orientation)
    panel.position
      .set(-0.313 * scale, 0.214 * scale, -0.57)
      .applyQuaternion(panel.quaternion)
      .add(viewer.transform.position)
    panel.updateMatrixWorld(true)
  }
  function reset() {
    anchored = false
    drag = null
    bg.material.color.set(0xffffff)
  }
  function update(viewer, state, inputs) {
    if (!anchored) anchor(viewer)
    if (drag && !inputs.includes(drag.owner)) stop()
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
      if (state.stock[id]) {
        b.material.map = label(titles[id] + ' ' + state.stock[id])
        b.material.color.set(0xbeb7ac)
        continue
      }
      b.material.map = label(text || titles[id])
      b.material.color.set(active ? 0xffce82 : 0xffffff)
    }
  }
  function onHandle(pos) {
    if (!pos) return false
    panel.worldToLocal(tip.copy(pos))
    return Math.abs(tip.x) < 0.148 && Math.abs(tip.y - 0.102) < 0.023 && Math.abs(tip.z) < 0.035
  }
  function stop() {
    drag = null
    bg.material.color.set(0xffffff)
  }
  function move(input, pressed, down, pin, ray, hover, now) {
    if (drag && drag.owner !== input) return false
    if (!drag) {
      if (!pressed) return false
      const direct = onHandle(pin)
      if (!direct && !(hover && ray)) return false
      const distance = direct ? 0 : grip.getWorldPosition(tip).distanceTo(ray.origin)
      const handle = direct ? pin : ray.at(distance, tip)
      drag = { owner: input, distance, offset: panel.position.clone().sub(handle), last: now }
      bg.material.color.set(0x99ffe1)
    }
    const pos = drag.distance ? ray?.at(drag.distance, tip) : pin
    if (!down || now - drag.last > 350) stop()
    else if (pos) {
      panel.position.copy(pos).add(drag.offset)
      panel.updateMatrixWorld(true)
      drag.last = now
    }
    return true
  }
  const targets = [...controls, bg]
  function point(ray, beam, start) {
    const hit = ray.intersectObjects(targets, false)[0]
    if (!hit) return
    beam?.draw(ray.ray, hit.distance, true, start)
    return hit.object.name || (onHandle(hit.point) ? 'drag' : undefined)
  }
  function highlight(action, pressed) {
    controls.find((b) => b.name === action)?.material.color.set(pressed ? 0xffbe60 : 0x92eed8)
  }
  return {
    panel,
    update,
    point,
    touch,
    highlight,
    move,
    reset,
    get moving() {
      return !!drag
    },
  }
}
