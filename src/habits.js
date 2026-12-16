import { MathUtils } from 'three'
const smooth = MathUtils.smoothstep

// C 组四拍。先转眼鼻再歪头，左右两次各停一下，最后抬头确认来人。
export const lookoutDuration = 4.25
export function lookAround(age, pose) {
  const s = (a, b) => smooth(age, a, b)
  const rise = s(0, 0.54) * (1 - s(3.65, lookoutDuration))
  const pan = (delay) =>
    -s(0.76 + delay, 1.1 + delay) +
    2 * s(1.61 + delay, 2.17 + delay) -
    s(2.63 + delay, 3.08 + delay)
  const up = s(2.84, 3.32)
  pose.lookout = rise
  for (const key of ['low', 'walk', 'sniff']) pose[key] = (pose[key] || 0) * (1 - rise)
  pose.turn = MathUtils.lerp(pose.turn || 0, 0.19 * pan(0), rise)
  pose.tilt = MathUtils.lerp(pose.tilt || 0, -0.39 * pan(0.1), rise)
  pose.gaze = MathUtils.lerp(pose.gaze || 0, -0.17 - 0.24 * up + 0.018 * Math.sin(age * 13), rise)
  return age < 0.85 ? 'rise' : age < 1.93 ? 'left' : age < 2.94 ? 'right' : 'up'
}

export function routine() {
  const mix = ['sniff', 'forage', 'wheel', 'dig']
  for (let i = mix.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[mix[i], mix[j]] = [mix[j], mix[i]]
  }
  return ['roam', ...mix, 'cache', 'wash', 'sleep', 'stretch']
}

const captions = {
  smell: '闻闻掌心的味道',
  look: '竖起耳朵，四处张望',
  wash: '舔舔小爪，揉揉脸',
  stretch: '伸个懒腰，打个哈欠',
  rest: '在掌心里眯一会儿',
  nap: '蜷起来打个小盹',
}
export function palmActivity(seconds, pose, selected = '') {
  const seq = ['smell', 'look', 'wash', 'stretch', 'rest', 'look', 'wash', 'smell', 'nap']
  const i = Math.floor(seconds / 2.85) % seq.length
  const u = seconds % 2.85,
    k = smooth(u, 0, 0.36) * (1 - smooth(u, 2.28, 2.85))
  const id = selected || seq[i]
  pose.tilt = 0.09 * Math.sin(seconds * 2)
  pose.turn = 0.19 * Math.sin(seconds * 1.1)
  if (id === 'smell') {
    pose.low += 0.48 * k
    pose.sniff = 0.46 * k * (0.7 + 0.3 * Math.cos(13 * u))
    pose.feel = k
  } else if (id === 'look') {
    pose.turn = 0.65 * k * Math.sin(u * 2.3)
    pose.gaze = -0.25 * k
    pose.stretch = 0.55 * k
  } else if (id === 'wash') {
    pose.wash = k
    pose.tilt = 0.19 * Math.cos(u * 6) * k
  } else if (id === 'stretch') {
    pose.stretch = k
    pose.gaze = -0.29 * k
    pose.yawn = k
  } else if (id === 'nap') {
    pose.sleep = k
    pose.low = 0.57 * k
  } else {
    pose.joy = 0.7 * k
    pose.low = 0.25 * k
  }
  return { id, caption: captions[id] }
}
