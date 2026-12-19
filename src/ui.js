import { foods, refills } from './food'
import { audio, unlock, toggle, play } from './audio'
const pictures = {
  carrot:
    '<g transform="rotate(36 24 24)"><path fill="#83c55b" d="M23 15Q8 5 17 5l5 4Q23 -6 27 8Q41 0 27 16Z"/><path fill="#ff923c" d="M14 19Q15 8 33 15Q39 20 25 44Q22 50 14 19Z"/><path d="M16 23h6m6 5h3m-11 6h4"/></g>',
  cabbage:
    '<path fill="#b4da58" d="M15 39Q2 26 13 15Q12 2 25 5Q37 4 36 18Q45 26 30 40Z"/><path fill="#83bf56" d="M17 40Q-1 27 7 16Q16 11 24 33Q32 12 41 17Q48 29 31 41Z"/><path fill="#fff4ca" d="M16 42 12 25 21 33 24 15 27 33 37 24 31 42Z"/>',
  water:
    '<path fill="#77cde8" d="M5 17h32v19q-2 9-28 3Z"/><path d="M37 20q15 4 0 13"/><ellipse cx="21" cy="17" rx="16" ry="5" fill="#baefff"/><path fill="#53bde9" d="M21 3q-12 13 0 13t0-13Z"/>',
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
const buttons = []
export function updateAudio() {
  const { sound, music } = audio
  $('sound').innerHTML = svg(
    '<path d="M3 9h4l5-4v14l-5-4H3z"/>' +
      (sound ? '<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>' : '<path d="m16 10 5 5m-5 0 5-5"/>'),
    24,
  )
  $('sound').title = $('sound').ariaLabel = sound ? '关闭音效' : '开启音效'
  $('music').title = $('music').ariaLabel = music ? '关闭背景音乐' : '开启背景音乐'
  $('music').setAttribute('aria-pressed', music)
}
export function controls(act, reset) {
  const dialog = document.querySelector('dialog')
  $('help').onclick = () =>
    panel(
      '和栗子玩一会儿',
      ...(document.body.classList.contains('garden')
        ? [
            '点「招招手」和栗子打招呼。在 MR 里，摊开左手或右手，掌心朝上邀请栗子。上方的双眼面板显示栗子看见的画面、动作和目标。点「一起玩」分享房间。',
            '两路百炼模型只接收虚拟双眼与活动状态，会产生调用费用。点双模型可暂停，网络不通时栗子照常活动。',
          ]
        : []),
      '在栗子身旁移动鼠标，看看它会不会跟着你转头。点栗子摸摸它，点食盆喂瓜子，或从左上角喂食篮选胡萝卜、白菜和水，点跑轮陪它运动。也可以按数字键 1 到 5 选择下方动作。',
      '选「捧起」，等栗子跑到手边，再跳上手掌。在掌心也能喂食、摸摸、哄睡和唤醒，选「放下」让它自己跑回去。',
      '点土盆添土，装满后再点邀请栗子刨土。把栗子拖到跑轮，它会自己决定跑不跑。栗子背过身就是想休息。继续抓摸会让它挥爪、张嘴咬，先放下它，收回手，等它平静。',
      '拖动食物可以换位置，拖到嘴边就能喂它。栗子吃掉或藏好的食物会从篮子里扣除。打开喂食篮就能免费模拟购买食物和倒水，头显里可点用完的那一格补给。补好后再点才会喂食。',
      '把栗子送到屋门口，偶尔能看到它坐在棉花窝里吃藏好的瓜子。点左下角看整个活动台，再点回到栗子身边。拖动空白处环顾，滚轮或双指缩放。',
    )
  $('close').onclick = $('ok').onclick = () => dialog.close()
  $('reset').onclick = reset
  window.addEventListener('pointerdown', unlock, { capture: true })
  window.addEventListener('keydown', unlock, { capture: true })
  for (const id of ['sound', 'music'])
    $(id).onclick = () => {
      toggle(id)
      updateAudio()
      if (id === 'sound') play('pet')
    }
  updateAudio()
  function open(show) {
    $('choices').hidden = !show
    $('tray').setAttribute('aria-expanded', show)
    if (show) $('choices').scrollIntoView({ block: 'nearest' })
  }
  $('tray').onclick = () => open($('choices').hidden)
  for (const [id, name] of Object.entries(foods)) {
    const btn = document.createElement('button')
    btn.dataset.kind = id
    btn.innerHTML = svg(pictures[id]) + '<span>' + name + '</span>'
    btn.onclick = () => {
      act(id)
      open(false)
    }
    const buy = document.createElement('button')
    buy.dataset.refill = id
    buy.textContent = refills[id]
    buy.onclick = () => act('refill-' + id)
    $('choices').append(btn, buy)
  }
  const note = document.createElement('small')
  note.id = 'stock-note'
  note.setAttribute('role', 'status')
  note.textContent = '游戏内补给 · 免费'
  $('choices').append(note)
  window.addEventListener('pointerdown', (e) => {
    if (!$('pantry').contains(e.target)) open(false)
  })
  actions.forEach((id, i) => {
    const btn = document.createElement('button')
    btn.id = id
    btn.innerHTML = svg(pictures[id]) + '<span>' + names[i] + '</span>'
    btn.onclick = () => {
      if (id === 'feed' && btn.dataset.empty === 'true') {
        if ($('drawer')?.hidden) $('settings').click()
        open(true)
      } else act(id)
    }
    document.querySelector('nav').append(btn)
    buttons.push(btn)
  })
  window.addEventListener('keydown', (e) => {
    if (
      document.body.classList.contains('immersive') ||
      document.querySelector('dialog[open]') ||
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey
    )
      return
    if (actions[e.key - 1]) act(actions[e.key - 1])
    if (e.key === 'Escape') {
      open(false)
      reset()
    }
  })
}
export function active(id, care = '') {
  buttons.forEach((btn, i) => {
    btn.setAttribute('aria-pressed', id === btn.id || care === btn.id)
    if (btn.disabled || btn.dataset.empty === 'true') return
    btn.lastChild.textContent =
      id === 'hold' && i === 2
        ? '放下'
        : (id === 'sleep' || care === 'sleep') && i === 4
          ? '唤醒'
          : id === 'wheel' && i === 3
            ? '回来'
            : names[i]
  })
}
