// 旋转、咀嚼和刨土由动画驱动，使用短噪声和共鸣音合成。
export const audio = { sound: true, music: true }
let ac,
  fx,
  bgm,
  noise,
  beat = 0,
  next = 0,
  last = '',
  due = 0
export function unlock() {
  if (!window.AudioContext) return
  if (!ac) {
    ac = new AudioContext()
    const channel = (enabled) => {
      const gain = ac.createGain()
      gain.gain.value = enabled ? 1 : 0
      gain.connect(ac.destination)
      return gain
    }
    fx = channel(audio.sound)
    bgm = channel(audio.music)
    noise = ac.createBuffer(1, Math.ceil(ac.sampleRate * 0.3), ac.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {})
}
export function toggle(id) {
  audio[id] = !audio[id]
  if (ac) (id === 'sound' ? fx : bgm).gain.setTargetAtTime(+audio[id], ac.currentTime, 0.018)
  if (id === 'music') next = 0
}
function sound(node, channel, time, length, volume, attack = 0.004) {
  const amp = ac.createGain()
  amp.gain.setValueAtTime(0, time)
  amp.gain.linearRampToValueAtTime(volume, time + attack)
  amp.gain.exponentialRampToValueAtTime(0.00001, time + length)
  node.connect(amp)
  amp.connect(channel)
}
function note(freq, time, length, vol, end = freq, ch = fx) {
  const osc = ac.createOscillator()
  osc.frequency.setValueAtTime(freq, time)
  osc.frequency.exponentialRampToValueAtTime(end, time + length)
  sound(osc, ch, time, length, vol, ch === bgm ? 0.024 : 0.004)
  osc.start(time)
  osc.stop(time + length)
}
function rustle(time, hz, len, vol) {
  const source = ac.createBufferSource(),
    filter = ac.createBiquadFilter()
  source.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = hz
  filter.Q.value = 0.85
  source.connect(filter)
  sound(filter, fx, time, len, vol)
  source.start(time, Math.random() * 0.05)
  source.stop(time + len)
}
export function play(id) {
  if (!ac || !audio.sound) return
  const cue = { pet: [660, 880], hold: [392, 494, 587], sleep: [523, 392, 330], idle: [440, 554] }
  cue[id]?.forEach((n, i) => note(n, ac.currentTime + i * 0.13, 0.49, 0.038))
}
// 八小节原创八音盒旋律，低声部分解和弦，睡觉时减弱。
const tune = [
  76, 79, 81, 0, 79, 76, 74, 0, 72, 0, 76, 79, 74, 0, 0, 0, 69, 72, 76, 0, 79, 81, 79, 76, 74, 0,
  72, 69, 67, 0, 0, 0, 76, 79, 84, 0, 83, 79, 76, 0, 74, 76, 79, 0, 81, 0, 79, 0, 77, 76, 74, 72,
  69, 0, 74, 0, 72, 0, 0, 79, 76, 0, 0, 0,
]
const roots = [48, 43, 45, 41, 48, 45, 41, 48]
const hz = (n) => 440 * 2 ** ((n - 69) / 12)
export function soundtrack({ wheel, dig, bite, foodSize, kind, sleep }) {
  if (!ac || ac.state !== 'running') return
  const time = ac.currentTime
  if (audio.music) {
    if (next < time) next = time
    while (next < time + 0.135) {
      const n = tune[beat],
        v = sleep > 0.15 ? 0.011 : 0.028
      if (n) {
        note(hz(n), next, 1.16, v, hz(n), bgm)
        note(hz(n) * 2, next, 0.46, v * 0.14, hz(n) * 2, bgm)
      }
      if (beat % 2 === 0) {
        const bass = hz(roots[beat >> 3] + [0, 7, 12, 7][(beat >> 1) % 4])
        note(bass, next, 1.94, v * 0.94, bass, bgm)
      }
      beat = (beat + 1) % tune.length
      next += 0.352
    }
  }
  const id = wheel > 0.08 ? 'wheel' : dig > 0.2 ? 'dig' : bite > 0.36 && foodSize > 0.08 ? kind : ''
  if (id !== last) {
    last = id
    due = time
  }
  if (!id || time < due || !audio.sound) return
  const jitter = 0.92 + Math.random() * 0.16
  if (id === 'wheel') {
    rustle(time, 710 * jitter, 0.21, 0.092 * wheel)
    note(238 * jitter, time, 0.085, 0.048 * wheel, 137)
    note(1080, time + 0.024, 0.044, 0.014 * wheel, 830)
    due = time + 0.12 / Math.max(wheel, 0.32)
  } else if (id === 'dig') {
    rustle(time, 1300 * jitter, 0.194, 0.19 * dig)
    rustle(time + 0.046, 2900 * jitter, 0.11, 0.09 * dig)
    due = time + 0.207 * jitter
  } else if (id === 'water') {
    note(510 * jitter, time, 0.135, 0.054, 1130)
    note(395, time + 0.079, 0.1, 0.021, 720)
    due = time + 0.42
  } else {
    if (id === 'feed') {
      rustle(time, 5100 * jitter, 0.033, 0.32)
      note(1900 * jitter, time + 0.006, 0.042, 0.064, 670)
      rustle(time + 0.058, 3350 * jitter, 0.065, 0.17)
    } else rustle(time, id === 'carrot' ? 3200 : 1800, 0.15, 0.205)
    rustle(time + 0.112, 1600 * jitter, 0.13, 0.102)
    due = time + 0.416 * jitter
  }
}
