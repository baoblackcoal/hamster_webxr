import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launchChrome } from './chrome.mjs'

const server = process.env.SITE ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      if (value.startsWith('lizi.local/')) this.canvas.dataset.address = value
      if (/^\d+%$/.test(value)) this.canvas.dataset.progress = value
      draw.call(this, value, ...args)
    }
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.scene = detail
    })
  })
  await page.goto(new URL('/hand/', process.env.SITE || server.resolvedUrls.local[0]).href)
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  const remote = (method, args) =>
    page.evaluate(([name, params]) => sim.remote.dispatch(name, params), [method, args])
  const snap = (name) => page.screenshot({ path: 'test-output/browser-mr-' + name + '.png' })
  const read = () =>
    page.evaluate(() => {
      const panel = scene.getObjectByName('virtual-browser')
      const { progress, address } = panel.material.map.image.dataset
      return {
        hands: ['left-hand', 'right-hand'].map((name) => scene.getObjectByName(name).visible),
        visible: panel.visible,
        status: document.querySelector('#status').textContent,
        progress: parseInt(progress),
        address,
        depth: panel.matrixWorld.elements[14],
      }
    })
  const wait = async (match) => {
    await page.waitForFunction(
      (value) => document.querySelector('#status').textContent.includes(value),
      match,
      { timeout: 5000 },
    )
  }
  await snap('desktop')
  await page.click('#start-xr')
  await wait('就绪')
  const start = await read()
  console.log('初始画面', start)
  assert.deepEqual(start.hands, [true, true])
  assert(start.visible && start.depth < -0.7)
  assert.equal(start.progress, 0)
  await snap('ready')
  const right = 'hand-right'
  const left = 'hand-left'
  const pose = (device, poseId) => remote('set_hand_pose', { device, poseId })
  const { position: head } = await remote('get_transform', { device: 'headset' })
  const positions = {}
  for (const device of [left, right]) {
    positions[device] = (await remote('get_transform', { device })).position
    await pose(device, 'point')
  }
  const move = (device, offset) => {
    const base = positions[device]
    return remote('set_transform', { device, position: { ...base, x: base.x + offset } })
  }
  const aim = (horizontal, vertical) =>
    remote('look_at', {
      device: 'headset',
      target: { x: head.x + horizontal, y: head.y + vertical, z: head.z - 0.89 },
    })
  const pinch = async (device) => {
    await pose(device, 'pinch')
    await wait((device === right ? '右手' : '左手') + ' · 已捏住')
  }
  const release = async (device) => {
    await pose(device, 'point')
    await page.waitForTimeout(220)
    await move(device, 0)
  }
  const slide = async (device, sign) => {
    await move(device, sign * 0.008)
    await move(device, sign * 0.024)
    await wait(sign > 0 ? '捏住右滑' : '捏住左滑')
    await page.waitForTimeout(480)
    const result = await read()
    console.log(result.status, result.address, result.progress)
    await release(device)
    return result
  }
  const swipe = async (device, sign) => {
    await pinch(device)
    return slide(device, sign)
  }
  const activate = async (horizontal, vertical) => {
    await aim(horizontal, vertical)
    await wait('原地捏放打开')
    await pinch(right)
    await wait('松开打开')
    await page.waitForTimeout(160)
    await release(right)
    await wait('已打开')
    return read()
  }

  await move(right, 0.06)
  await move(right, 0)
  assert.equal((await read()).progress, 0)
  await aim(-0.4, 0.02)
  await wait('原地捏放打开')
  await snap('aim')
  await pinch(right)
  await page.waitForTimeout(550)
  assert.equal((await read()).address, start.address, '长按链接不可自动打开')
  await move(right, 0.01)
  await wait('再向右滑一点')
  assert.equal((await read()).progress, 0)
  const later = await slide(right, 1)
  assert.match(later.status, /右手.*捏住右滑.*向下滚动/)
  assert(later.progress > 0 && later.progress < 60)
  assert.equal((await read()).address, start.address, '链接上滑动不能跳转')
  await aim(0, 0)
  await snap('read')
  const earlier = await swipe(left, -1)
  assert.equal(earlier.progress, 0)
  assert.match(earlier.status, /左手.*捏住左滑.*向上滚动/)
  const edge = await swipe(right, -1)
  assert.equal(edge.progress, 0)
  assert.match(edge.status, /已到页首/)

  const opened = await activate(-0.4, 0.02)
  assert.match(opened.address, /forest$/)
  await aim(0, 0)
  await snap('article')
  const article = await swipe(left, 1)
  assert(article.progress > 0)
  assert.match(article.status, /左手.*捏住右滑.*向下滚动/)
  assert.equal(article.address, opened.address)
  const back = await activate(-0.59, 0.44)
  assert.equal(back.address, start.address)
  assert.equal(back.progress, 0)
  const forward = await activate(-0.49, 0.44)
  assert.equal(forward.address, article.address)
  assert.equal(forward.progress, article.progress)
  await aim(0, 0)
  const second = await swipe(right, 1)
  assert(second.progress > article.progress)
  const reverse = await swipe(right, -1)
  assert.equal(reverse.progress, article.progress)
  assert.match(reverse.status, /右手.*捏住左滑.*向上滚动/)
  for (let count = 0; count < 4 && (await read()).progress < 100; count++) {
    await swipe(left, 1)
  }
  const single = await swipe(left, 1)
  assert.equal(single.progress, 100)
  assert.match(single.status, /已到页底/)
  await pinch(right)
  await remote('set_connected', { device: right, connected: false })
  assert.deepEqual((await read()).hands, [true, false])
  await remote('set_connected', { device: left, connected: false })
  await wait('未检测到手')
  assert.deepEqual((await read()).hands, [false, false])
  await remote('set_connected', { device: right, connected: true })
  await wait('请先松开指尖')
  await move(right, -0.05)
  await page.waitForTimeout(300)
  assert.equal((await read()).progress, single.progress)
  await release(right)
  await wait('右手已就绪')
  const resumed = await swipe(right, -1)
  assert(resumed.progress < single.progress)
  await page.evaluate(() => sim.activeSession.end())
  await page.waitForSelector('#start-xr:enabled')
  assert.equal((await read()).visible, false)
  assert.equal(await page.textContent('h1'), '晨雾里的松林')
  assert(Math.abs(parseInt(await page.textContent('#progress')) - resumed.progress) < 2)
  assert.deepEqual(errors, [])
  console.log('IWER 双手捏住横滑、链接防误触、历史恢复、边界、断开重连和退出进度通过')
} finally {
  await browser.close()
  await server?.close()
}
