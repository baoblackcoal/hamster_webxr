import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { illuminate } from '../light'
import { hamster } from '../hamster'
import { habitat } from './habitat'
import { vision } from './eyes'
import { explore } from './explore'
import { model } from './model'

const $ = (id) => document.getElementById(id)
const renderer = new T.WebGLRenderer({ canvas: $('habitat'), antialias: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene()
scene.background = new T.Color(0xffdcb2)
illuminate(scene)
const home = habitat(scene)
const pet = hamster(scene)
const camera = new T.PerspectiveCamera(31, 1, 0.1, 100)
const orbit = new OrbitControls(camera, renderer.domElement)
orbit.enablePan = false
orbit.enableDamping = true
orbit.minPolarAngle = 0.22
orbit.maxPolarAngle = 1.49
function resetView() {
  const aspect = innerWidth / innerHeight
  const distance =
    aspect < 0.95 ? Math.min(30, Math.max(16, 14 / aspect)) : Math.max(14.15, 23.5 / aspect + 2.8)
  orbit.target.set(0, aspect < 0.95 ? 1.4 : 1.56, 0)
  camera.position
    .set(0, distance * (aspect < 0.95 ? 0.45 : 0.327), distance * (aspect < 0.95 ? 0.893 : 0.945))
    .add(orbit.target)
  orbit.minDistance = 5
  orbit.maxDistance = distance * 1.45
  orbit.update()
}
function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.setSize(innerWidth, innerHeight, false)
  resetView()
}
resize()
addEventListener('resize', resize)
const view = vision(renderer, scene, pet)
const mind = explore(pet, home)
const ai = model(view, mind)
let last = 0,
  scan = -1,
  paused = false,
  eyes = { front: Infinity, left: Infinity, right: Infinity }
let resumeModels = true,
  pausedText = ''
const data = document.body.dataset
const icons = [...document.querySelectorAll('.seeds i')]
function mission({ done, eaten, progress, seen, leg, available = 1, spawned = 1 }) {
  if (data.eaten !== String(eaten)) {
    $('count').textContent = '已吃 ' + eaten + ' / 3'
    icons.forEach((icon, i) => icon.classList.toggle('eaten', i < eaten))
  }
  if (data.progress !== String(progress)) {
    $('lap').textContent = '绕行 ' + progress + '%'
    document.querySelector('progress').value = progress
  }
  if (data.done !== String(done) || data.eaten !== String(eaten))
    $('task').textContent = done
      ? '任务完成'
      : eaten === 3
        ? '回到起点'
        : '找第' + ['一', '二', '三'][eaten] + '颗瓜子'
  Object.assign(data, { done, eaten, progress, seen, leg, available, spawned })
}
function start() {
  mission({ done: false, eaten: 0, progress: 0, seen: 0, leg: 0 })
  data.avoid = data.contacts = '0'
  data.paused = 'false'
  scan = -1
  eyes = { front: Infinity, left: Infinity, right: Infinity }
  resumeModels = true
  ai.start(true)
}
start()
function pause(value) {
  paused = value
  document.body.dataset.paused = String(value)
  $('pause').title = $('pause').ariaLabel = value ? '继续' : '暂停'
  $('pause')
    .querySelector('path')
    .setAttribute('d', value ? 'M6 4v16l13-8Z' : 'M8 5v14m8-14v14')
  if (value) {
    resumeModels = ai.enabled
    pausedText = $('thought').textContent
    if (resumeModels) ai.stop('已暂停')
    else $('thought').textContent = '已暂停'
  } else if (resumeModels) ai.start()
  else $('thought').textContent = pausedText
}
$('pause').onclick = () => pause(!paused)
$('reset').onclick = () => {
  resumeModels = false
  pause(false)
  mind.reset()
  start()
  resetView()
}
$('blocks').onclick = () => {
  home.blocks.visible = !home.blocks.visible
  $('blocks').setAttribute('aria-pressed', home.blocks.visible)
  if (home.blocks.visible) home.constrain(pet.pivot.position)
  scan = -1
}
$('help').onclick = () => ai.show()
$('brain').onclick = () => {
  if (data.done === 'true') return $('reset').click()
  if (!ai.local) return ai.show()
  if (ai.enabled) {
    resumeModels = false
    ai.stop()
  } else {
    resumeModels = true
    pause(false)
  }
}
document.addEventListener('visibilitychange', () => {
  if (paused || data.done === 'true') return
  if (document.hidden) {
    if (ai.enabled) ai.stop('切回本页后继续')
  } else if (resumeModels) ai.start()
})
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.09, (now - last) / 1000)
  last = now
  if (camera.aspect < 0.95) {
    const next = T.MathUtils.damp(orbit.target.x, pet.pivot.position.x * 0.72, 2.6, dt)
    camera.position.x += next - orbit.target.x
    orbit.target.x = next
  }
  orbit.update()
  if (!paused && !document.hidden) {
    const state = mind.update(dt, eyes)
    if (data.action !== state.action) {
      data.action = state.action
      $('action').textContent = state.label
    }
    if (now - scan >= 95 || scan < 0) {
      scan = now
      eyes = view.capture()
      data.avoid = state.avoidance
      data.contacts = state.bump
      mission(state)
      ai.update(now, state, eyes)
    }
  }
  renderer.render(scene, camera)
})
