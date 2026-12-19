import { allowedActions, allowedGoals } from '../shared/garden-policy.js'
import { launchChrome } from './chrome.mjs'
import assert from 'node:assert/strict'

const b = await launchChrome()
try {
  const p = await b.newPage({ viewport: { width: 1120, height: 760 } })
  const received = new Set(),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', async (r) => {
    if (!r.url().endsWith('/api/vision')) return
    try {
      const { model, ms, goal, action } = await r.json()
      console.log(r.status(), model, goal || action, ms)
      if (r.ok) {
        const { companion: c, kind } = r.request().postDataJSON()
        if (kind === 'fast' ? !allowedActions(c).includes(action) : !allowedGoals(c).includes(goal))
          errors.push('返回值不在当前候选中')
        received.add(model)
      }
    } catch {}
  })
  await p.addInitScript(() => {
    window.calls = []
    window.encounters = new Set()
    window.activity = new Set()
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        const { action, encounter, phase } = document.body.dataset
        if (encounter) encounters.add(encounter)
        if (action && action !== 'idle') activity.add(action)
        if (phase) activity.add(phase)
      }).observe(document.body, {
        attributes: true,
        attributeFilter: ['data-action', 'data-encounter', 'data-phase'],
      }),
    )
    const send = window.fetch
    window.fetch = (url, init) => {
      if (String(url).endsWith('/api/vision')) {
        const { kind, companion } = JSON.parse(init.body)
        const { focus, phase, plan, target, signal, aim } = companion
        calls.push({
          kind,
          wish: companion.life.wish,
          choosing: companion.life.choosing,
          complete: companion.life.complete,
          mode: companion.mode,
          progress: companion.life.done.length,
          activity: [...activity].join(','),
          focus,
          phase,
          plan,
          target,
          signal,
          aim,
          time: Math.round(performance.now()),
        })
      }
      if (String(url).endsWith('/api/vision') && JSON.parse(init.body).kind === 'fast')
        activity.clear()
      return send(url, init)
    }
  })
  await p.goto(new URL('/vision_mr', process.env.SITE).href, { timeout: 60000 })
  await p.waitForSelector('body[data-online=yes]')
  await p.waitForFunction(
    () => +document.body.dataset.fastOK >= 1 && +document.body.dataset.slowOK >= 1,
  )
  await p.click('#wave')
  await p.waitForTimeout(1600)
  for (let i = 0; i < 17; i++) {
    await p.mouse.move(570 + Math.sin(i / 3) * 66, 345)
    await p.waitForTimeout(300)
  }
  await p.click('#overview')
  await p.waitForTimeout(2950)
  await p.screenshot({ path: 'test-output/garden-map.jpg', quality: 95 })
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(2300)
  await p.screenshot({ path: 'test-output/garden-map-mobile.jpg', quality: 95 })
  await p.setViewportSize({ width: 1120, height: 760 })
  await p.click('#overview')
  await p.waitForFunction(() => calls.filter((c) => c.kind === 'slow').length >= 2, null, {
    timeout: 175000,
  })
  const samples = await p.evaluate(() => calls)
  console.table(samples)
  assert.equal(samples[0].kind, 'slow')
  for (const row of samples) {
    assert.equal(row.mode, 'idle')
    assert(row.choosing)
    if (row.kind === 'fast') assert(row.wish && !row.complete)
    else assert(!row.wish || row.complete)
  }
  for (const id of ['fast', 'slow']) {
    const times = samples.filter((c) => c.kind === id).map((c) => c.time)
    const intervals = times.slice(1).map((v, i) => v - times[i])
    console.log(id, '请求间隔 ms', intervals)
    assert(intervals.length >= 1)
    assert(intervals.every((n) => n >= (id === 'fast' ? 4990 : 29990)))
  }
  assert(
    samples.some((c) => c.focus === 'hand' || c.focus === 'person') ||
      (await p.evaluate(() => [...encounters].some((x) => /hand|person/.test(x)))),
  )
  assert(received.has('decision-model') && received.has('qwen3.8-omni-flash'))
  assert.deepEqual(errors, [])
  assert(await p.isVisible('#drawer'))
  assert(await p.isVisible('#binoculars'))
  await p.screenshot({ path: 'test-output/vision-mr-live.jpg', quality: 95 })
} finally {
  await b.close()
}
