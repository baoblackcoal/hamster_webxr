import * as T from 'three'
import { texture, add } from '../shapes'
import { $ } from '../ui'

// 透明窗口后的两块屏幕直接采样眼相机的渲染目标。文字只在内容改变时更新。
export function xrDisplay(scene, textures) {
  const width = 960,
    height = 596,
    unit = 0.5 / width
  const map = texture(width, height, () => {})
  const ctx = map.image.getContext('2d')
  const panel = add(
    scene,
    new T.Mesh(
      new T.PlaneGeometry(width * unit, height * unit),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    ),
  )
  panel.name = 'vision-panel'
  panel.visible = false
  panel.renderOrder = 9
  const windows = [32, 496]
  for (const [i, feed] of textures.entries()) {
    const view = add(
      panel,
      new T.Mesh(
        new T.PlaneGeometry(432 * unit, 243 * unit),
        new T.MeshBasicMaterial({ map: feed, toneMapped: false }),
      ),
    )
    view.name = i ? 'vision-right' : 'vision-left'
    view.position.set(
      (windows[i] + 216 - width / 2) * unit,
      (height / 2 - 85 - 121.5) * unit,
      -0.001,
    )
  }
  const nodes = [
    $('brain').querySelector('b'),
    $('nearby'),
    $('reflex'),
    $('wish'),
    $('time-left'),
    $('task-goal'),
    $('task-result'),
  ]
  let previous = []
  function box(x, y, w, h, r, color) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = color
    ctx.fill()
  }
  function line(text, x, y, size, color, maxWidth) {
    ctx.fillStyle = color
    ctx.font = 'bold ' + size + 'px "Microsoft YaHei", sans-serif'
    ctx.fillText(text, x, y, maxWidth)
  }
  function update() {
    if (nodes.every((node, i) => node.textContent === previous[i])) return
    previous = nodes.map((node) => node.textContent)
    const [mode, nearby, fast, slow, time, goal, result] = previous
    const bottom = goal ? height : 504
    ctx.clearRect(0, 0, width, height)
    ctx.textBaseline = 'middle'
    box(2, 2, width - 4, bottom - 4, 44, '#9ce8cf')
    box(6, 6, width - 12, bottom - 12, 40, '#103536')
    line('栗子的视野', 34, 47, 42, '#fff5d7', 224)
    box(270, 20, 321, 52, 26, '#23544e')
    ctx.textAlign = 'center'
    line(mode, 365, 47, 34, '#abffe0', 162)
    line(time, 516, 47, 34, '#ffe6ad', 115)
    ctx.textAlign = 'right'
    line(nearby, 926, 48, 36, '#d5f6ea', 320)
    ctx.textAlign = 'left'
    for (const [i, x] of windows.entries()) {
      ctx.clearRect(x + 1, 86, 430, 241)
      box(x + 13, 259, 111, 55, 22, '#122f32e8')
      line(i ? '右眼' : '左眼', x + 32, 288, 36, '#ffffff', 78)
    }
    for (const [i, text] of [fast, slow].entries()) {
      const y = 379 + i * 71
      box(32, y - 28, 182, 56, 19, i ? '#ffdf9f' : '#a5f2d5')
      ctx.textAlign = 'center'
      line(i ? '小任务：' : '动作：', 130, y + 1, 37, '#103536', 148)
      ctx.textAlign = 'left'
      line(text, 238, y + 1, 45, '#fff9e5', 690)
    }
    if (goal) {
      line(goal, 34, 515, 36, '#ffe4ac', 430)
      ctx.textAlign = 'right'
      line(result, 926, 515, 36, '#a5f2d5', 448)
      ctx.textAlign = 'left'
      const steps = $('task-meter').children
      const size = 898 / steps.length
      for (let i = 0; i < steps.length; i++) {
        box(
          34 + size * i,
          550,
          size - 6,
          12,
          6,
          steps[i].classList.contains('filled') ? '#8bf5ce' : '#42615f',
        )
      }
    }
    map.needsUpdate = true
  }
  return {
    panel,
    update,
    timerLabel(id) {
      const duration = $('model-duration')
      if (id === 'model-toggle') return $('timer-toggle').textContent + ' ' + duration.value + '分'
      if (id === 'time-minus') return '时长 −'
      if (id === 'time-plus') return '时长 +'
    },
    adjustTimer(id) {
      const duration = $('model-duration')
      if (!this.timerLabel(id)) return
      if (duration.disabled) return '当前设备未控制双模型'
      if (id === 'model-toggle') $('timer-toggle').click()
      else {
        const index = duration.selectedIndex + (id === 'time-minus' ? -1 : 1)
        if (!duration.options[index]) return index < 0 ? '最短 1 分钟' : '最长 30 分钟'
        duration.selectedIndex = index
        duration.dispatchEvent(new Event('change'))
      }
      return $('brain').querySelector('b').textContent + duration.value + ' 分钟'
    },
    anchor(world, eye) {
      world.localToWorld(panel.position.set(0, 6.55, -2))
      panel.lookAt(eye)
      panel.visible = true
    },
    hide() {
      panel.visible = false
    },
  }
}
