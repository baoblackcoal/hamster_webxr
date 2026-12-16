import { lanes, payload, decode, valid } from '../cloud/model.js'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { stdin } from 'node:process'
import { createServer as createVite } from 'vite'

const origin = 'http://localhost:5173'
const host = '127.0.0.1'
const port = 5188
if (existsSync('.env.vision.local')) process.loadEnvFile('.env.vision.local')
const workspace = process.env.BAILIAN_WORKSPACE_ID
if (!workspace || !/^(llm|ws)-[a-z0-9-]+$/.test(workspace))
  throw Error('请先在 .env.vision.local 设置北京地域的 BAILIAN_WORKSPACE_ID')
const service = workspace + '.cn-beijing.maas.aliyuncs.com'

const base = 'https://' + service + '/compatible-mode/v1/'
async function readKey() {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY.trim()
  if (!stdin.isTTY) throw Error('请设置 DASHSCOPE_API_KEY 或使用交互终端')
  stdin.setRawMode(true)
  console.log('请输入百炼 API Key（隐藏输入，不会写入本地文件）')
  let key = ''
  try {
    return await new Promise((resolve, reject) => {
      const onData = (buf) => {
        for (const ch of buf.toString()) {
          if (ch === '\x03') return reject(Error('已取消'))
          if (ch === '\r' || ch === '\n') {
            stdin.off('data', onData)
            resolve(key.trim())
            return
          }
          if (ch === '\b' || ch === '\x7f') key = key.slice(0, -1)
          else key += ch
        }
      }
      stdin.on('data', onData)
    })
  } finally {
    stdin.setRawMode(false)
    stdin.pause()
  }
}
const key = await readKey()
if (!/^sk-[a-zA-Z0-9_.-]{12,}$/.test(key)) throw Error('API Key 格式有误，请重新启动')

if (process.argv.includes('--publish-model')) {
  const { spawn } = await import('node:child_process')
  const child = spawn(
    process.execPath,
    [
      'node_modules/wrangler/bin/wrangler.js',
      'secret',
      'put',
      'MODEL',
      '--config',
      'cloud/wrangler.jsonc',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  child.stdin.end(JSON.stringify({ workspace, key }))
  const [status] = await (await import('node:events')).once(child, 'exit')
  if (status !== 0) throw Error('发布失败')
}
for (const lane of Object.values(lanes)) Object.assign(lane, { busy: false, last: 0, recent: [] })

const server = createServer(async (req, res) => {
  const send = (code, reply) => {
    if (res.destroyed) return
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(reply))
  }
  if (
    req.headers.host !== host + ':' + port ||
    req.headers.origin !== origin ||
    req.url !== '/api/vision'
  )
    return send(403, { message: '只接受本机演示' })
  res.setHeader('Access-Control-Allow-Origin', origin)
  if (req.method === 'GET') return send(200, { garden: 'wishes-v1' })
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    })
    return res.end()
  }
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
    return send(403, { message: '请求无效' })
  const size = Number(req.headers['content-length'])
  if (!Number.isInteger(size) || size < 1 || size > 160000)
    return send(400, { message: '画面大小异常' })
  let input
  try {
    let body = ''
    for await (const chunk of req) body += chunk
    input = JSON.parse(body)
  } catch {
    return send(400, { message: '未能读取画面' })
  }
  if (!valid(input)) return send(400, { message: '视野无效' })
  const kind = input.kind
  const lane = lanes[kind]
  // 服务常驻时自动释放三分钟前的请求记录，单局仍有独立调用上限。
  const now = Date.now()
  lane.recent = lane.recent.filter((time) => now - time < 180000)
  if (lane.busy || now - lane.last < lane.gap || lane.recent.length >= lane.max)
    return send(429, { message: '请求已限流' })
  lane.last = now
  lane.busy = true
  lane.recent.push(now)
  const cancel = new AbortController()
  res.on('close', () => cancel.abort())
  try {
    const response = await fetch(base + lane.path, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(lane.timeout)]),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload(lane, input)),
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) {
      const code = String(json.error?.code || json.code || 'unknown')
      console.log(
        lane.model,
        response.status,
        /^[a-zA-Z0-9._-]{1,48}$/.test(code) ? code : 'unknown',
      )
      return send(502, { message: '百炼返回 ' + response.status })
    }
    const result = decode(lane, json, input.companion)
    if (!result) return send(502, { message: '回复格式异常' })
    console.log(
      lane.model,
      lane.recent.length,
      result.action || result.goal,
      Date.now() - lane.last,
      'ms',
      json.usage?.total_tokens ?? '-',
      'tokens',
    )
    send(200, { ...result, model: lane.model, ms: Date.now() - now })
  } catch (e) {
    console.log(lane.model, e.name, e.cause?.code || '')
    send(502, { message: '模型连接失败' })
  } finally {
    lane.busy = false
  }
})
const existing = await fetch(origin + '/vision', { signal: AbortSignal.timeout(1800) }).catch(
  () => null,
)
if (!existing) {
  const vite = await createVite({ server: { host: 'localhost', port: 5173, strictPort: true } })
  await vite.listen()
} else if (!(await existing.text()).includes('/src/vision/main.js'))
  throw Error('5173 端口已有其他应用')
server.listen(port, host, () => console.log('本机双眼演示 ' + origin + '/vision'))
