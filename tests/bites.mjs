import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const browser = await launchChrome()
try {
  const page = await browser.newPage()
  // 使用同一套音效代码在浏览器离线渲染，逐帧安排咬合时间，只导出进食声。
  const source = await readFile(new URL('../src/audio.js', import.meta.url), 'utf8')
  const { stats, pcm } = await page.evaluate(async (source) => {
    const ctx = new OfflineAudioContext(1, 44100 * 9, 44100)
    let now = 0
    window.AudioContext = class {
      constructor() {
        return new Proxy(ctx, {
          get(target, key) {
            if (key === 'state') return 'running'
            if (key === 'currentTime') return now
            const value = target[key]
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      }
    }
    const app = await import(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })))
    app.audio.music = false
    app.unlock()
    const kinds = ['feed', 'cabbage', 'carrot']
    for (const [i, kind] of kinds.entries()) {
      for (let frame = 0; frame < 180; frame++) {
        now = i * 3 + frame / 60
        app.soundtrack({ kind, bite: frame >= 6 && frame < 127 ? 1 : 0, foodSize: 1 })
      }
    }
    const samples = (await ctx.startRendering()).getChannelData(0)
    const stats = kinds.map((kind, i) => {
      const slice = samples.subarray(132300 * i, 132300 * (i + 1))
      let peak = 0,
        energy = 0,
        diff = 0
      for (let j = 1; j < slice.length; j++) {
        peak = Math.max(peak, Math.abs(slice[j]))
        energy += slice[j] ** 2
        diff += (slice[j] - slice[j - 1]) ** 2
      }
      return {
        kind,
        peak,
        rms: Math.sqrt(energy / slice.length),
        brightness: Math.sqrt(diff / energy),
      }
    })
    const pcm = new Int16Array(samples.length)
    for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 32767
    const bytes = new Uint8Array(pcm.buffer)
    let data = ''
    for (let i = 0; i < bytes.length; i += 8192)
      data += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return { stats, pcm: btoa(data) }
  }, source)
  console.table(stats)
  for (const track of stats) assert(track.rms > 0.003 && track.peak < 1)
  assert(stats[0].brightness > stats[2].brightness)
  const buf = Buffer.from(pcm, 'base64')
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(36 + buf.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(44100, 24)
  header.writeUInt32LE(88200, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(buf.length, 40)
  await mkdir('test-output', { recursive: true })
  await writeFile('test-output/bites.wav', Buffer.concat([header, buf]))
} finally {
  await browser.close()
}
