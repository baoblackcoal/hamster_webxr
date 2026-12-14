import { aimMenu } from './menu.mjs'
import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4201, strictPort: true } })
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1200, height: 820 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const snap = (id) => page.screenshot({ path: 'test-output/care-' + id + '.png' })
const wait = (field, id, timeout = 11000) =>
  page.waitForSelector('body[data-' + field + '="' + id + '"]', { timeout })
const pause = (ms) => page.waitForTimeout(ms)
const click = (id) => page.click('#' + id)
try {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) window.scene = o
    })
    window.timers = {}
    window.addEventListener('DOMContentLoaded', () => {
      new MutationObserver((records) => {
        if (
          records.some((r) => r.attributeName === 'data-food' && r.oldValue === 'feed') &&
          document.body.dataset.phase === 'palm'
        ) {
          timers.feed = { start: performance.now() }
        }
        const seed = timers.feed
        if (seed && !seed.elapsed && document.body.dataset.seeds === '20')
          seed.elapsed = performance.now() - seed.start
      }).observe(document.body, {
        attributes: true,
        attributeOldValue: true,
        attributeFilter: ['data-food', 'data-seeds'],
      })
      const buttons = document.querySelectorAll('#choices [data-kind]')
      new MutationObserver(() => {
        for (const b of buttons) {
          const key = b.dataset.kind
          const prev = timers[key]
          if (b.textContent.includes('5秒') && (!prev || prev.elapsed))
            timers[key] = { start: performance.now() }
          if (!b.disabled && prev && !prev.elapsed) prev.elapsed = performance.now() - prev.start
        }
      }).observe(document.getElementById('choices'), {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      })
    })
    // 在 Web Audio 输出端旁接分析器，检测实际产生的音频波形。
    window.meters = []
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...rest) {
      if (dest instanceof AudioDestinationNode) {
        const tap = this.context.createAnalyser()
        connect.call(this, tap)
        meters.push(tap)
      }
      return connect.call(this, dest, ...rest)
    }
  })
  await page.goto(process.env.SITE || 'http://localhost:4201/')
  await wait('action', 'idle')
  const level = () =>
    page.evaluate(() =>
      meters.map((tap) => {
        const b = new Float32Array(tap.fftSize)
        tap.getFloatTimeDomainData(b)
        return Math.max(...b.map(Math.abs))
      }),
    )
  async function audible(channel) {
    let max = 0
    for (let i = 0; i < 13; i++) {
      max = Math.max(max, (await level())[channel] || 0)
      if (max > 0.001) return
      await pause(45)
    }
    throw Error('音轨没有可测信号 ' + channel)
  }
  await click('tray')
  await snap('tray')
  await audible(1)
  await click('music')
  await pause(430)
  assert((await level())[1] < 0.0001)
  await click('wheel')
  await pause(1600)
  await audible(0)
  await click('sound')
  await pause(430)
  assert((await level())[0] < 0.0001)
  await click('sound')
  await click('music')
  await click('hold')
  await wait('phase', 'palm')
  await click('sleep')
  await wait('sleeping', 'yes')
  await pause(900)
  await snap('sleep')
  assert.equal(await page.textContent('#sleep'), '唤醒')
  await click('sleep')
  await wait('palm', 'wake')
  await wait('sleeping', '')
  for (const id of ['feed', 'carrot', 'cabbage', 'water']) {
    await click('tray')
    await page.click('#choices [data-kind=' + id + ']')
    await wait('food', id)
    await audible(0)
    await snap('web-' + id)
    assert.equal(await page.getAttribute('body', 'data-phase'), 'palm')
    await pause(700)
  }
  console.log('网页掌上喂食、睡醒、背景音乐、音效和静音波形通过')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  await click('mr')
  await page.waitForFunction(() => sim.activeSession)
  const remote = (m, a) => page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [m, a])
  const { position: h } = await remote('get_transform', { device: 'headset' })
  const left = 'hand-left',
    right = 'hand-right'
  const pose = (poseId, device = right) => remote('set_hand_pose', { device, poseId })
  const move = async (
    [x, y, z],
    anchor = 'index-tip',
    device = right,
    orientation = { pitch: 0, yaw: 0, roll: 0 },
  ) => {
    await remote('set_transform', {
      device,
      position: { x: x + h.x, y: y + h.y, z: z + h.z },
      orientation,
      anchor,
    })
  }
  const position = (name) =>
    page.evaluate((name) => {
      const o = scene.getObjectByName(name)
      const point = name.startsWith('pickup-') ? o.children.at(-1) : o
      return point.getWorldPosition(o.position.clone()).toArray()
    }, name)
  await pose('point')
  await pose('open', left)
  await move([-0.13, -0.11, -0.37], 'grip', left, { palm: 'down', fingers: 'forward' })
  await pause(400)
  await remote('select', { device: right })
  await page.waitForFunction(() => scene.getObjectByName('care-panel').visible)
  await pause(480)
  const size = await page.evaluate(() => {
    const rug = scene.getObjectByName('platform')
    const scale = rug.getWorldScale(rug.scale.clone())
    return [scale.x * 2, scale.z * 2]
  })
  console.log('MR 台面实测宽、深（米）', size)
  assert(Math.abs(size[0] - 0.78) < 0.003 && Math.abs(size[1] - 0.675) < 0.003)
  const pointMenu = aimMenu(page, remote, h)
  const aim = async (id) => {
    await pointMenu(id)
    await pause(300)
    await pose('pinch')
    await pause(300)
    await pose('point')
    await pause(320)
  }
  await aim('music')
  assert.equal(await page.getAttribute('#music', 'aria-pressed'), 'false')
  await aim('music')
  assert.equal(await page.getAttribute('#music', 'aria-pressed'), 'true')
  await page.waitForFunction(() => !document.getElementById('feed').disabled)
  const cheeks = () =>
    page.evaluate(() => scene.getObjectByName('mochi-head').morphTargetInfluences)
  const feedSide = async (side) => {
    const target = await page.evaluate((side) => {
      const mouth = scene.getObjectByName('mouth')
      return mouth.parent.localToWorld(mouth.position.clone().setX(0.421 * side)).toArray()
    }, side)
    await move(target)
  }
  const pip = await position('pickup-feed')
  await move(pip)
  await pause(260)
  await pose('pinch')
  await move(pip)
  await wait('pickup', 'feed', 2400)
  await feedSide(1)
  await wait('food', 'feed')
  await pose('open')
  await pause(420)
  assert.equal(await page.getAttribute('body', 'data-food'), 'feed')
  assert.deepEqual(await cheeks(), [0, 0])
  await move([0.15, -0.11, -0.35])
  await wait('action', 'idle')
  console.log('MR 右侧喂食后', await cheeks())
  assert.deepEqual(await cheeks(), [0, 2 / 3])
  console.log('菜单音乐开关、垫上手喂瓜子、嘴边松手不误触通过')
  await move([-0.13, -0.11, -0.37], 'grip', left, { palm: 'up', fingers: 'forward' })
  await wait('phase', 'palm')
  await aim('sleep')
  await wait('sleeping', 'yes')
  await pause(750)
  await snap('xr-sleep')
  await aim('sleep')
  await wait('sleeping', '')
  await pause(1200)
  for (const id of ['feed', 'carrot', 'cabbage', 'water']) {
    await page.evaluate((id) => delete timers[id], id)
    let source = await position('pickup-' + id)
    const grab = async () => {
      await move(source)
      await pause(290)
      await pose('pinch')
      await move(source)
      await wait('pickup', id, 2400)
      await pause(180)
    }
    await grab()
    if (id === 'feed') {
      assert.equal(await page.getAttribute('body', 'data-seeds'), '19')
      await pose('open')
      await wait('pickup', '')
      assert.equal(await page.getAttribute('body', 'data-food'), '')
      await pause(420)
      await wait('seeds', '20')
      await grab()
      const name = await page.evaluate(
        () => scene.getObjectByName('bowl-contents').children.find((o) => !o.visible).name,
      )
      const dest = await page.evaluate(() => {
        const pot = scene.getObjectByName('pickup-feed')
        return pot.parent.localToWorld(pot.position.clone().set(0.48, 0.33, 2.63)).toArray()
      })
      await move(dest)
      await pause(360)
      await pose('open')
      await wait('pickup', '')
      await wait('seeds', '20')
      source = await position(name)
      assert(Math.hypot(source[0] - dest[0], source[2] - dest[2]) < 0.022, '瓜子没有放到指定位置')
      await grab()
      assert.equal(await page.evaluate((name) => scene.getObjectByName(name).visible, name), false)
      assert.equal(await page.getAttribute('body', 'data-seeds'), '19')
      console.log('食盆仅少一颗，松手移位后能再次捏取同一颗')
    } else {
      const dest = await page.evaluate((id) => {
        const obj = scene.getObjectByName('pickup-' + id)
        const local = {
          carrot: [0.05, 0.32, 1.44],
          cabbage: [-0.8, 0.5, -1.15],
          // 将水杯放在旧垫面以外，再用手捏起。
          water: [4.93, 0.5, 1.83],
        }
        return obj.parent.localToWorld(obj.position.clone().fromArray(local[id])).toArray()
      }, id)
      await move(dest)
      await pause(360)
      await pose('open')
      await wait('pickup', '')
      await pause(260)
      source = await position('pickup-' + id)
      assert(Math.hypot(source[0] - dest[0], source[2] - dest[2]) < 0.022, id + ' 没有放到指定位置')
      await grab()
      console.log('移动后重新捏取', id)
    }
    await move([0.075, -0.023, -0.41])
    await pause(350)
    await snap('pinch-' + id)
    if (id === 'feed') await feedSide(-1)
    else await move(await position('mouth'))
    await wait('food', id, 3200)
    await pose('open')
    await pause(280)
    await move([0.18, -0.1, -0.38])
    await pause(550)
    if (id === 'feed') assert.deepEqual(await cheeks(), [0, 2 / 3])
    await snap('xr-' + id)
    assert.equal(await page.getAttribute('body', 'data-phase'), 'palm')
    await wait('food', '')
    console.log('MR 掌心喂食后', id, await cheeks())
    assert.deepEqual(await cheeks(), [1, 2 / 3])
    await page.waitForFunction((id) => window.timers[id]?.start, id, { timeout: 2000 })
    const inspect = () =>
      page.evaluate(
        (id) => ({
          visible:
            id === 'feed'
              ? document.body.dataset.seeds === '20'
              : scene.getObjectByName('pickup-' + id).visible,
          disabled: document.querySelector('#choices [data-kind=' + id + ']').disabled,
        }),
        id,
      )
    await pause(4200)
    assert.deepEqual(await inspect(), { visible: false, disabled: id !== 'feed' })
    await page.waitForFunction((id) => window.timers[id]?.elapsed, id, { timeout: 2500 })
    const elapsed = await page.evaluate((id) => window.timers[id].elapsed, id)
    assert.deepEqual(await inspect(), { visible: true, disabled: false })
    console.log('IWER 双手喂食，吃完至补充间隔（毫秒）', id, elapsed)
    assert(elapsed >= 4880 && elapsed < 5500)
  }
  await pose('pinch', left)
  await wait('action', 'idle')
  await page.evaluate(() => sim.activeSession.end())
  assert.deepEqual(errors, [])
  console.log('掌上睡醒、捏取、松开取消和回程通过')
} catch (e) {
  await snap('failure')
  console.log(
    errors,
    await page.evaluate(() => ({
      ...document.body.dataset,
      caption: document.querySelector('#caption').textContent,
    })),
  )
  throw e
} finally {
  await browser.close()
  await server?.close()
}
