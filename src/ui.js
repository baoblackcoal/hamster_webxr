const pictures = {
  feed: '<g transform="rotate(32 25 24)"><path fill="#67412b" d="M25 3C20 9 9 23 11 34c3 15 24 15 27 0C40 23 31 9 25 3Z"/><path stroke="#ffdaa0" stroke-width="3.4" d="M24 9Q11 34 21 40M27 13Q37 33 29 39"/></g><path fill="#ffcb57" d="m9 4 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  pet: '<g transform="rotate(26 24 24)"><path fill="#ffca93" d="M11 38C8 33 4 24 6 22q3-3 8 4V12q2-6 6-1v8V8q3-6 6 0v11V9q4-5 6 1v11-7q5-4 6 1v15q-1 6-5 9v5H15v-4Z"/><path d="M14 26q8 0 8 7"/></g><path fill="#ff7867" d="M38 17 31 9q-2-7 6-5l1 2q5-6 8 0 2 4-8 11Z"/>',
  hold: '<path fill="#ff907b" d="M24 23Q7 12 15 6q5-4 9 2 6-7 10-2 6 7-10 17Z"/><g fill="#ffcc98"><path id="hand" d="M20 44v-5C9 36 5 31 4 25L3 14q3-4 5 0l3 11q2-6 7 1l5 6v12Z"/><use href="#hand" transform="translate(48) scale(-1 1)"/></g><path d="m11 25 5 6m21-6-5 6"/>',
  wheel:
    '<path fill="#f4b460" d="M12 40h24q6 1 5 5H7q-1-4 5-5Z"/><circle fill="#7dd7c2" cx="24" cy="22" r="19"/><circle fill="#d2f3da" cx="24" cy="22" r="14"/><path stroke="#5b927b" d="M24 9v26M11 22h26M15 13l18 18m0-18L15 31"/><circle fill="#ffc25c" cx="24" cy="22" r="5"/>',
  sleep:
    '<path fill="#ffd568" d="M24 4a20 20 0 1 0 19 25A17 17 0 0 1 24 4Z"/><path fill="#ffb742" d="m36 3 3 6 6 1-5 5 1 6-6-3-6 3 1-7-4-5 7-1Z"/><path d="M12 25q3 4 6 0"/><path stroke="#ff9663" stroke-width="3" d="M11 30h3"/>',
}
export const $ = (id) => document.getElementById(id)
const svg = (body, view = 48) => '<svg viewBox="0 0 ' + view + ' ' + view + '">' + body + '</svg>'
export const actions = ['feed', 'pet', 'hold', 'wheel', 'sleep']
export const names = ['喂食', '摸摸', '捧起', '跑轮', '哄睡']
export function panel(title, ...paragraphs) {
  document.querySelector('h2').textContent = title
  $('info').replaceChildren(
    ...paragraphs.map((s) => {
      const p = document.createElement('p')
      p.textContent = s
      return p
    }),
  )
  document.querySelector('dialog').showModal()
}
let sound = true,
  ac
export function play(key) {
  if (!sound || !window.AudioContext) return
  ac ??= new AudioContext()
  ac.resume()
  const tones = {
    feed: [590, 780, 990],
    pet: [740, 990],
    hold: [494, 622, 740],
    wheel: [622, 740, 932, 1109],
    sleep: [622, 494, 370],
    idle: [660, 520],
  }
  ;(tones[key] || tones.pet).forEach((note, i) => {
    const time = ac.currentTime + i * 0.096
    const g = ac.createGain(),
      o = ac.createOscillator()
    o.frequency.value = note
    o.connect(g)
    g.connect(ac.destination)
    g.gain.setValueAtTime(0, time)
    g.gain.linearRampToValueAtTime(0.057, time + 0.019)
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.47)
    o.start(time)
    o.stop(time + 0.5)
  })
}
const buttons = []
export function controls(act, reset) {
  const dialog = document.querySelector('dialog')
  $('help').onclick = () =>
    panel(
      '和栗子玩一会儿',
      '在栗子身旁移动鼠标，看看它会不会跟着你转头。点栗子摸摸它，点食盆喂瓜子，点跑轮陪它运动。也可以按数字键 1 到 5 选择下方动作。',
      '选「捧起」，等栗子跑到手边，再跳上手掌。点击「摸摸」可以在掌心里轻抚，选「放下」让它自己跑回去。',
      '安静观察一会儿，栗子会四处探路、自己去食盆找吃的、刨垫料藏粮、跑轮和打盹。轻点熟睡的栗子可以唤醒它。',
      '拖动场景环顾，滚轮或双指缩放。点右下角按钮恢复视角。',
    )
  $('close').onclick = $('ok').onclick = () => dialog.close()
  $('reset').onclick = reset
  function update() {
    $('sound').innerHTML = svg(
      '<path d="M3 9h4l5-4v14l-5-4H3z"/>' +
        (sound ? '<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>' : '<path d="m16 10 5 5m-5 0 5-5"/>'),
      24,
    )
    $('sound').title = $('sound').ariaLabel = sound ? '关闭声音' : '开启声音'
  }
  $('sound').onclick = () => {
    sound = !sound
    update()
    play('pet')
  }
  update()
  actions.forEach((id, i) => {
    const btn = document.createElement('button')
    btn.id = id
    btn.innerHTML = svg(pictures[id]) + '<span>' + names[i] + '</span>'
    btn.onclick = () => act(id)
    document.querySelector('nav').append(btn)
    buttons.push(btn)
  })
  window.addEventListener('keydown', (e) => {
    if (dialog.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (actions[e.key - 1]) act(actions[e.key - 1])
    if (e.key === 'Escape') reset()
  })
}
export function active(id) {
  buttons.forEach((btn, i) => {
    btn.setAttribute('aria-pressed', id === btn.id)
    btn.lastChild.textContent =
      id === 'hold' && i === 2
        ? '放下'
        : id === 'sleep' && i === 4
          ? '唤醒'
          : id === 'wheel' && i === 3
            ? '回来'
            : names[i]
  })
}
