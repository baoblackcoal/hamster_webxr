import { DurableObject } from 'cloudflare:workers'
import { valid, lanes, payload, decode } from './model.js'

const reply = (message, status = 400) =>
  Response.json({ message }, { status, headers: { 'cache-control': 'no-store' } })
function jpeg(url) {
  const raw = atob(url.slice(23))
  const n = (i) => raw.charCodeAt(i) * 256 + raw.charCodeAt(i + 1)
  if (n(0) !== 0xffd8 || n(raw.length - 2) !== 0xffd9) return false
  for (let i = 2; i < raw.length - 10 && raw.charCodeAt(i) === 255;) {
    const tag = raw.charCodeAt(i + 1)
    if (tag === 192 || tag === 194) return n(i + 5) === 180 && n(i + 7) === 320
    if (tag === 218 || n(i + 2) < 2) return false
    i += 2 + n(i + 2)
  }
  return false
}
const allowed = [
  'pet',
  'hold',
  'sleep',
  'feed',
  'carrot',
  'water',
  'cabbage',
  'wheel',
  'soil',
  'wave',
  'refill-feed',
  'refill-carrot',
  'refill-cabbage',
  'refill-water',
]
export class Garden extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/api/room') {
      if (this.ctx.getWebSockets().length >= 4) return new Response('房间已满', { status: 429 })
      const [client, socket] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(socket)
      socket.serializeAttachment({
        id: crypto.randomUUID(),
        mr: false,
        active: true,
        since: Date.now(),
      })
      this.roster()
      return new Response(null, { status: 101, webSocket: client })
    }
    if (!this.env.MODEL) return reply('模型未配置', 503)
    if (
      !request.headers.get('content-type')?.startsWith('application/json') ||
      !(+request.headers.get('content-length') <= 160000)
    )
      return reply('仅接受虚拟视野')
    let input
    try {
      const body = await request.text()
      if (body.length > 160000) throw Error()
      input = JSON.parse(body)
      if (!valid(input) || !input.images.every(jpeg)) throw Error()
    } catch {
      return reply('请使用双眼画面')
    }
    const { kind } = input
    const lane = lanes[kind]
    const now = Date.now()
    // 仅存数量。所有房间和两个页面共用每日总额，页面刷新不会重置。
    const day = Math.floor(now / 86400000)
    const ok = this.ctx.storage.transactionSync(() => {
      const db = this.ctx.storage.sql
      db.exec(
        'CREATE TABLE IF NOT EXISTS usage (kind TEXT PRIMARY KEY, day INTEGER, count INTEGER, last INTEGER)',
      )
      const row = db.exec('SELECT * FROM usage WHERE kind=?', kind).toArray()[0]
      const count = row?.day === day ? row.count : 0
      // 同一时刻允许三位伙伴进入，之后按模型间隔补充一次。
      const interval = kind === 'fast' ? 300 : 800
      const next = Math.max(now, row?.last || 0)
      if (count >= (kind === 'fast' ? 1200 : 300) || next - now > 2 * interval) return false
      db.exec('INSERT OR REPLACE INTO usage VALUES(?,?,?,?)', kind, day, count + 1, next + interval)
      return true
    })
    if (!ok) return reply('云端繁忙或今日体验已用完', 429)
    try {
      const { workspace, key } =
        typeof this.env.MODEL === 'string' ? JSON.parse(this.env.MODEL) : this.env.MODEL
      if (!key || !workspace) return reply('配置缺失', 503)
      if (!/^(llm|ws)-[a-z0-9-]+$/.test(workspace)) return reply('空间未配置', 503)
      const response = await fetch(
        'https://' + workspace + '.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/' + lane.path,
        {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(kind === 'fast' ? 6200 : 13500),
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(payload(lane, input)),
        },
      )
      if (!response.ok) return reply('百炼返回 ' + response.status, 502)
      const output = decode(lane, await response.json(), input.companion)
      if (!output) return reply('未识别的动作', 502)
      return Response.json(
        { ...output, model: lane.model, ms: Date.now() - now },
        { headers: { 'cache-control': 'no-store' } },
      )
    } catch (e) {
      const msg = String(e.message)
      const code = /time|abort/i.test(msg)
        ? '超时'
        : /redirect/i.test(msg)
          ? '转发方式'
          : /ssl|tls|cert/i.test(msg)
            ? 'TLS'
            : /dns|resolve/i.test(msg)
              ? '域名'
              : /json|parse/i.test(msg)
                ? '格式'
                : /not a function/i.test(msg)
                  ? '运行时兼容'
                  : '连接异常'
      return reply('模型' + code + ' ' + (Date.now() - now) + 'ms', 502)
    }
  }
  members(exclude) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== exclude && ws.readyState === 1)
      .map((ws) => ({ ws, ...ws.deserializeAttachment() }))
      .sort(
        (a, b) =>
          Number(b.active) - Number(a.active) ||
          Number(b.mr) - Number(a.mr) ||
          a.since - b.since ||
          a.id.localeCompare(b.id),
      )
  }
  roster(exclude) {
    const list = this.members(exclude)
    for (const m of list)
      m.ws.send(
        JSON.stringify({
          type: 'room',
          host: m === list[0],
          count: list.length,
          mr: list.filter((p) => p.mr).length,
        }),
      )
  }
  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4800) return ws.close(1009, 'size')
    let packet
    try {
      packet = JSON.parse(raw)
    } catch {
      return
    }
    const meta = ws.deserializeAttachment()
    if (packet?.type === 'role') {
      ws.serializeAttachment({ ...meta, mr: !!packet.mr, active: !!packet.active })
      this.roster()
      return
    }
    const list = this.members()
    if (packet?.type === 'act' && allowed.includes(packet.id) && list[0]?.ws !== ws) {
      if (Date.now() - (meta.at || 0) < 200) return
      ws.serializeAttachment({ ...meta, at: Date.now() })
      list[0]?.ws.send(JSON.stringify({ type: 'act', id: packet.id }))
    }
    if (packet?.type === 'pose' && list[0]?.ws === ws) {
      for (const p of list.slice(1)) if (p.active) p.ws.send(raw)
    }
  }
  webSocketClose(ws) {
    this.roster(ws)
  }
  webSocketError(ws) {
    this.roster(ws)
  }
}
export default {
  fetch() {
    return new Response(null, { status: 404 })
  },
}
