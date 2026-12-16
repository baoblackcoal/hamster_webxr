import { endpoint } from './endpoint'
import { labels } from './explore'
const $ = (id) => document.getElementById(id)
const data = document.body.dataset
const local = !!endpoint
const goals = { patrol: '沿墙搜寻', seek: '追踪瓜子', inspect: '仔细嗅探', home: '回到起点' }
const config = {
  fast: { gap: 1500, limit: 32, timeout: 7400 },
  slow: { gap: 8000, limit: 7, timeout: 15500 },
}
export function model(view, mind) {
  let active,
    goal,
    lanes,
    reason,
    session = 0
  function stop(message = '已关闭模型') {
    session++
    for (const lane of Object.values(lanes || {})) lane.request?.abort()
    active = false
    reason = message
    mind.clear()
    $('brain').setAttribute('aria-pressed', 'false')
    $('brain').querySelector('span').textContent = data.done === 'true' ? '再玩一次' : '双模型决策'
    $('goal').hidden = true
    $('thought').textContent = message
    data.model = 'local'
    data.fast = data.slow = 'off'
  }
  function start(fresh = false) {
    if (fresh) {
      stop()
      lanes = {}
      for (const key of Object.keys(config)) {
        lanes[key] = { count: 0, success: 0, failures: 0, next: 0, text: '正在看' }
        data[key + 'Calls'] = data[key + 'OK'] = '0'
      }
      goal = 'patrol'
    }
    if (!local) return stop('浏览器视觉 · 本机可用双模型')
    if (active || data.done === 'true') return
    if (document.hidden) return stop('切回本页后继续')
    if (!fresh) for (const lane of Object.values(lanes)) lane.failures = 0
    session++
    active = true
    data.model = 'dual'
    data.fast = data.slow = 'pending'
    $('brain').setAttribute('aria-pressed', 'true')
    $('brain').querySelector('span').textContent = '停止决策'
    $('thought').textContent = 'decision-model · 正在看'
    $('goal').textContent = '千问 · 正在观察'
    $('goal').hidden = false
  }
  function show() {
    $('description').textContent =
      '每次只有一颗瓜子，吃完才会在新位置出现下一颗。栗子用双眼寻找橙圈，绕过路障去吃，再接着沿墙走。吃完三颗、绕笼一圈并回到起点就完成了。'
    $('hint').textContent = local
      ? '打开本页或重新觅食时会自动发送虚拟视野给百炼。decision-model 选择步伐，qwen3.8-omni-flash 规划搜寻策略。每局最多 32 次快决策、7 次慢决策，按账户计费，随时可以停止。'
      : '当前使用浏览器视觉。要启用双模型，在项目目录运行 npm run demo:vision，再打开本机演示。打开后会自动调用百炼，按账户计费。'
    $('local').hidden = local
    document.querySelector('dialog').showModal()
  }
  async function think(kind, eyes, state) {
    const id = session,
      lane = lanes[kind],
      settings = config[kind]
    const controller = new AbortController()
    lane.request = controller
    lane.next = performance.now() + settings.gap
    data[kind + 'Calls'] = String(++lane.count)
    const bearing = mind.bearing()
    const timer = setTimeout(() => controller.abort(), settings.timeout)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          kind,
          images: view.snapshot(),
          history: mind.history(),
          goal,
          task: {
            eaten: state.eaten,
            progress: state.progress,
            food: state.food,
            corner: state.corner,
          },
          space: [eyes.left, eyes.front, eyes.right].map(
            (n) => Math.round(Math.min(10, n) * 10) / 10,
          ),
        }),
      })
      const reply = await response.json()
      if (session !== id) return
      if (!response.ok) throw Error(reply.message)
      if (kind === 'slow') {
        if (!Object.hasOwn(goals, reply.goal)) throw Error()
        goal = reply.goal
        mind.strategy(goal)
        lane.text = goals[goal] + (reply.note ? ' · ' + reply.note : '')
      } else {
        if (!['walk', 'hurry', 'sniff', 'approach'].includes(reply.action)) throw Error()
        lane.text = mind.choose(reply.action, bearing) ? labels[reply.action] : '重新观察'
      }
      lane.failures = 0
      data[kind] = 'ready'
      data[kind + 'OK'] = String(++lane.success)
    } catch (e) {
      if (session !== id) return
      lane.failures++
      data[kind] = 'error'
      lane.text =
        e.name === 'AbortError'
          ? '超时'
          : e.name === 'TypeError'
            ? '服务未启动'
            : e.message || '回复无效'
      if (kind === 'slow') mind.strategy((goal = 'patrol'))
      if (data.fast === 'error' && data.slow === 'error') stop('本地觅食 · ' + lane.text)
    } finally {
      clearTimeout(timer)
      if (lane.request === controller) lane.request = null
    }
  }
  function update(now, state, eyes) {
    if (state.done) {
      if (data.model !== 'complete') {
        const n = lanes.fast.success,
          m = lanes.slow.success
        stop(
          n || m
            ? '任务完成 · 快决策 ' + n + ' 次，千问 ' + m + ' 次'
            : '任务完成 · 三颗瓜子都吃完啦',
        )
        data.model = 'complete'
      }
      return
    }
    if (!active) {
      $('thought').textContent = reason
      return
    }
    let available = false
    for (const [kind, lane] of Object.entries(lanes)) {
      if (lane.request) {
        available = true
        continue
      }
      if (lane.count >= config[kind].limit || lane.failures >= 2) continue
      available = true
      if (
        now >= lane.next &&
        state.action !== 'eat' &&
        !(kind === 'fast' && state.action === 'turn')
      )
        think(kind, eyes, state)
    }
    if (!available) return stop('本地继续觅食 · 本局模型调用已结束')
    const report = (title, lane) =>
      title + ' ' + lane.count + ' · ' + (lane.request ? '观察中' : lane.text)
    $('thought').textContent = report('decision-model', lanes.fast)
    $('goal').textContent = report('千问', lanes.slow)
  }
  return {
    get enabled() {
      return active
    },
    get local() {
      return local
    },
    start,
    show,
    stop,
    update,
  }
}
