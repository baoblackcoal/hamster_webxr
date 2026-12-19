import { hosted } from '../vision/endpoint'
import { $, active } from '../ui'
import { soundtrack } from '../audio'

const data = document.body.dataset
const validPoint = (p) =>
  Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x) && Math.abs(x) < 50)
function valid(packet) {
  const { state, p, y, treats, seeds, thought } = packet
  return (
    validPoint(p) &&
    Number.isFinite(y) &&
    Number.isFinite(state?.clock) &&
    Number.isFinite(state.reach) &&
    Number.isFinite(state.lift) &&
    state.stock &&
    typeof state.stage === 'string' &&
    typeof state.mode === 'string' &&
    typeof state.caption === 'string' &&
    typeof state.mood === 'string' &&
    state.pose &&
    Array.isArray(state.pose.cheeks) &&
    state.pose.cheeks.length === 2 &&
    state.pose.cheeks.every(Number.isFinite) &&
    Object.values(state.pose).every(
      (x) =>
        Number.isFinite(x) ||
        typeof x === 'boolean' ||
        typeof x === 'string' ||
        x === state.pose.cheeks,
    ) &&
    Array.isArray(treats) &&
    treats.every((t) => Array.isArray(t) && validPoint(t.slice(0, 3))) &&
    Array.isArray(seeds) &&
    seeds.length <= 3 &&
    seeds.every((n) => n === 1 || n === -1) &&
    Array.isArray(thought) &&
    thought.length === 3 &&
    thought.every((s) => typeof s === 'string') &&
    Number.isFinite(packet.spin) &&
    Number.isFinite(packet.size)
  )
}
export function join({ renderer, world, env, pet, person, game }, onAction, onChange, mind) {
  const room = /^#[0-9a-f]{32}$/.test(location.hash)
    ? location.hash.slice(1)
    : crypto.randomUUID().replaceAll('-', '')
  history.replaceState(null, '', '#' + room)
  let socket,
    host = !hosted,
    count = 0,
    last = 0,
    remote = null,
    role = '',
    retry,
    closed = false
  function send(packet) {
    if (socket?.readyState === 1) socket.send(JSON.stringify(packet))
  }
  function presence() {
    const mr = renderer.xr.isPresenting && world.visible
    const next = JSON.stringify({ type: 'role', mr, active: mr || !document.hidden })
    if (socket?.readyState === 1 && role !== next) {
      socket.send(next)
      role = next
    }
  }
  function roster(n, mr) {
    count = n
    data.online = n ? 'yes' : 'no'
    data.people = String(n)
    data.host = String(host)
    data.mrPeers = String(mr)
    $('invite').querySelector('span').textContent =
      n > 1 ? (mr ? 'MR · ' : '') + n + '人' : '一起玩'
    $('connection').textContent = n
      ? '花园里有 ' + n + ' 位伙伴，' + mr + ' 位正在使用头显。'
      : hosted
        ? '正在连接花园，连接成功后可邀请伙伴。'
        : '请在正式网站使用跨设备邀请。'
    $('copy').disabled = !n
  }
  function change(next) {
    if (next === host) return
    host = next
    if (host && remote) {
      pet.pivot.position.fromArray(remote.p)
      game.restore(remote.seeds, remote.state.energy)
      game.supplies.resume(remote.treats)
      mind.restore(remote.mind)
      remote = null
    }
    onChange()
  }
  function connect() {
    if (!hosted || closed) return
    socket = new WebSocket('wss://' + location.host + '/api/room?id=' + room)
    socket.onopen = () => {
      role = ''
      presence()
    }
    socket.onmessage = ({ data: raw }) => {
      let packet
      try {
        packet = JSON.parse(raw)
      } catch {
        return
      }
      if (packet.type === 'room') {
        change(packet.host)
        roster(packet.count, packet.mr)
      } else if (host && packet.type === 'act') onAction(packet.id)
      else if (!host && packet.type === 'pose' && valid(packet)) remote = packet
    }
    socket.onclose = () => {
      change(true)
      roster(0, 0)
      if (!closed) retry = setTimeout(connect, 4500)
    }
  }
  roster(0, 0)
  connect()
  document.addEventListener('visibilitychange', presence)
  window.addEventListener('pagehide', () => {
    closed = true
    clearTimeout(retry)
    socket?.close()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      closed = false
      connect()
    }
  })
  $('invite').onclick = () => {
    $('link').value = location.origin + '/vision_mr#' + room
    $('copy').textContent = '复制邀请链接'
    $('share').showModal()
  }
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('link').value)
      $('copy').textContent = '已复制'
    } catch {
      $('link').select()
      $('copy').textContent = '请复制上面的地址'
    }
  }
  return {
    get host() {
      return host
    },
    get remoteMind() {
      return remote?.mind
    },
    request(id) {
      send({ type: 'act', id })
    },
    publish(now, state) {
      presence()
      if (!host || count < 2 || now - last < 110 || socket?.bufferedAmount > 18000) return
      last = now
      const treats = env.pantry.map(({ root: r, spent }) => [
        ...r.position.toArray().map((x) => +x.toFixed(3)),
        +r.visible,
        +(r.parent === world),
        +spent,
      ])
      send({
        type: 'pose',
        state,
        mind: mind.read(),
        p: pet.pivot.position.toArray(),
        y: pet.root.rotation.y,
        size: pet.root.scale.x,
        spin: env.ride.hoop.rotation.z,
        seeds: game.memoir(),
        treats,
        nearby: $('nearby').textContent,
        thought: [$('reflex').textContent, $('wish').textContent, $('caption').textContent],
      })
    },
    replica(dt, mobile) {
      if (host || !remote || renderer.xr.isPresenting) return
      const { state, p, y, size, spin, seeds, thought, treats } = remote
      const { mode, pose, clock, care, mood, reach, snack, onHand, lift } = state
      if (onHand) {
        // 头显掌心可能超出网页相机视野，在网页端映射到虚拟饲主的手掌。
        pet.pivot.position.set(
          Math.tanh(p[0] * 0.3) * (mobile ? 0.55 : 1.13),
          0,
          0.68 + Math.tanh(p[2] * 0.18) * 0.42,
        )
      } else pet.pivot.position.fromArray(p)
      pet.root.rotation.y = y
      pet.root.scale.setScalar(size)
      pet.ground.visible = !onHand && mode !== 'carry' && mode !== 'sleep'
      const handHeight = onHand ? 1.03 + Math.tanh((lift - 1) * 0.3) * 0.4 : lift
      pet.pose(clock, onHand ? { ...pose, lift: handHeight } : pose)
      env.ride.hoop.rotation.z = spin
      env.flowers.update(clock, dt, false)
      person.pose(
        clock,
        pet.pivot.position,
        mode,
        reach,
        mobile ? -1.785 : -2.074,
        handHeight,
        snack,
        pose.withdraw,
      )
      const bowl = env.bowl.getObjectByName('bowl-contents')
      for (const [i, { root }] of env.pantry.entries()) {
        const t = treats[i]
        if (!t) continue
        const parent = t[4] ? world : bowl
        if (parent !== root.parent) parent.add(root)
        root.position.fromArray(t)
        root.visible = !!t[3]
      }
      game.supplies.reflect(state.stock, treats)
      soundtrack(pose)
      active(mode, care)
      if ($('bubble').childElementCount) $('bubble').replaceChildren()
      if (data.phase !== state.stage) data.phase = state.stage
      if (data.sleeping !== (state.sleeping ? 'yes' : ''))
        data.sleeping = state.sleeping ? 'yes' : ''
      if (data.action !== mode) data.action = mode
      if (data.mood !== mood) data.mood = mood
      if (data.stored !== String(seeds.length)) data.stored = seeds.length
      for (const [key, value] of [
        ['reflex', thought[0]],
        ['wish', thought[1]],
        ['nearby', typeof remote.nearby === 'string' ? remote.nearby.slice(0, 32) : '同步观察中'],
        ['caption', thought[2]],
        ['mood', mood],
      ]) {
        if ($(key).textContent !== value) $(key).textContent = value
      }
      return state
    },
  }
}
