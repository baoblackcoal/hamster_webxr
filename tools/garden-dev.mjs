import { valid } from '../cloud/model.js'

// 旧版常驻服务只会返回动作。用无图片、无计费的探测确认能提供愿望，再发送视野。
const local = 'http://127.0.0.1:5188/api/vision'
const origin = 'http://localhost:5173'
const cloud = 'https://lizi.owonai.top'
async function supportsWishes() {
  try {
    const res = await fetch(local, {
      headers: { Origin: origin },
      redirect: 'error',
      signal: AbortSignal.timeout(750),
    })
    return res.ok && (await res.json()).garden === 'wishes-v1'
  } catch {
    return false
  }
}

export function gardenDev(server) {
  server.middlewares.use('/api/vision', async (req, res) => {
    const send = (status, body) => {
      if (res.destroyed) return
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (
      req.method !== 'POST' ||
      req.headers.host !== 'localhost:5173' ||
      req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, { message: '仅接受本机花园请求' })
    let body = ''
    try {
      for await (const chunk of req) {
        body += chunk
        if (body.length > 160000) throw Error()
      }
      const input = JSON.parse(body)
      if (!input.companion?.life || !valid(input)) throw Error()
    } catch {
      return send(400, { message: '视野无效' })
    }
    const cancel = new AbortController()
    res.on('close', () => cancel.abort())
    try {
      const useLocal = await supportsWishes()
      const result = await fetch(useLocal ? local : cloud + '/api/vision', {
        method: 'POST',
        redirect: 'error',
        body,
        headers: { 'Content-Type': 'application/json', Origin: useLocal ? origin : cloud },
        signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(17000)]),
      })
      res.setHeader('X-Garden-Source', useLocal ? 'local' : 'cloud')
      send(result.status, await result.json())
    } catch {
      send(502, { message: '模型连接失败' })
    }
  })
}
