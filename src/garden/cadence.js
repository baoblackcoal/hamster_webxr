// 每次实际发出请求才排下一次。动作或任务跨过截止时间时，只补一次决策。
export function decisionLanes() {
  const lane = (id, name, min, maxGap) => ({ id, name, min, maxGap, next: 0, count: 0, ok: 0 })
  return {
    fast: lane('reflex', '快', 5000, 20000),
    slow: lane('wish', '千问', 30000, 60000),
  }
}

export function startDecision(lane, time) {
  lane.last = time
  lane.backoff = 0
  lane.next = time + lane.min + Math.random() * (lane.maxGap - lane.min)
}

export function nextDecision(lanes, time, life, free) {
  if (!free || life.upset || lanes.fast.controller || lanes.slow.controller) return
  const kind = !life.wish || life.complete ? 'slow' : 'fast'
  const lane = lanes[kind]
  if (time >= lane.next && time >= (lane.accepted ?? -Infinity) + lane.min) return kind
}

// 不同设备的 performance.now() 起点不同，只传剩余等待时间。
export function saveCadence(lanes, now) {
  return Object.fromEntries(
    Object.entries(lanes).map(([id, lane]) => [
      id,
      {
        wait: Math.max(0, lane.controller ? lane.last + 3500 - now : lane.next - now),
        minimum: Math.max(0, (lane.accepted ?? -Infinity) + lane.min - now),
        retry: Math.max(0, (lane.backoff || 0) - now),
        count: lane.count,
        ok: lane.ok,
      },
    ]),
  )
}

export function restoreCadence(lanes, saved, now) {
  for (const [id, lane] of Object.entries(lanes)) {
    const item = saved?.[id]
    if (
      !item ||
      ![item.wait, item.minimum, item.retry, item.count, item.ok].every(
        (v) => Number.isFinite(v) && v >= 0,
      )
    )
      continue
    lane.backoff = now + Math.min(item.retry, 30000)
    lane.accepted = lane.last = now + Math.min(item.minimum, lane.min) - lane.min
    lane.next = Math.max(lane.backoff, now + Math.min(item.wait, lane.maxGap))
    lane.count = item.count
    lane.ok = item.ok
  }
}
