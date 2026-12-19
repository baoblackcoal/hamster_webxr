import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.env.SITE
  ? null
  : await preview({ preview: { port: 4207, strictPort: true } })
const browser = await launchChrome()
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const wait = (key, value, timeout = 11000) =>
  page.waitForSelector('body[data-' + key + '="' + value + '"]', { timeout })
const pause = (ms) => page.waitForTimeout(ms)
const snap = (id) => page.screenshot({ path: 'test-output/garden-' + id + '.jpg', quality: 93 })
const data = () => page.evaluate(() => ({ ...document.body.dataset }))
const action = (id) => wait('action', id)
try {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) {
        window.scene = o
        o.onBeforeRender = (_, __, cam) => (window.camera = cam)
      }
    })
  })
  await page.goto(process.env.SITE || 'http://localhost:4207/')
  await action('idle')
  if (!process.argv.includes('--xr')) {
    const point = (name, xyz) =>
      page.evaluate(
        ([name, xyz]) => {
          const o = scene.getObjectByName(name)
          const p = xyz
            ? o.parent.localToWorld(o.position.clone().fromArray(xyz))
            : o.getWorldPosition(o.position.clone())
          p.project(camera)
          return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2]
        },
        [name, xyz],
      )
    await page.waitForFunction(() => window.camera)
    const drag = async (from, to) => {
      await page.mouse.move(...from)
      await page.mouse.down()
      await page.mouse.move(...to, { steps: 12 })
      await page.mouse.up()
      await pause(130)
    }
    await drag(
      await point('pickup-carrot', [3.94, 0.28, 2.97]),
      await point('pickup-carrot', [0.13, 0, 1.32]),
    )
    const carrot = await page.evaluate(() =>
      scene.getObjectByName('pickup-carrot').position.toArray(),
    )
    console.log('网页移动胡萝卜', carrot)
    assert(Math.abs(carrot[0] - 0.13) < 0.15)
    await drag(await point('seed-17'), await point('pickup-feed', [-0.62, 0, 1.24]))
    assert.equal((await data()).seeds, '20')
    assert(
      Math.abs((await page.evaluate(() => scene.getObjectByName('seed-17').position.x)) + 0.62) <
        0.12,
    )
    await snap('move')
    await wait('butterfly', 'nectar', 15000)
    await snap('nectar')
    await wait('action', 'chase', 60000)
    await page.waitForFunction(
      () => scene.getObjectByName('mouth').parent.parent.position.y > 0.46,
      null,
      { timeout: 2500 },
    )
    const forward = await page.evaluate(() => {
      const fly = scene.getObjectByName('butterfly'),
        mouth = scene.getObjectByName('mouth')
      return (
        fly.getWorldPosition(fly.position.clone()).z -
        mouth.getWorldPosition(mouth.position.clone()).z
      )
    })
    assert(forward > 0.12, '起跳时蝴蝶应在栗子前方')
    await snap('chase')
    console.log('网页取放、停花、低飞与跃起扑蝶通过')
    await page.reload()
    await action('idle')
    await page.click('#feed')
    await wait('pouch', 'full')
    await action('idle')
    assert.equal((await data()).pouch, 'full')
    await page.click('#sleep')
    await wait('phase', 'nest-snack')
    await pause(1280)
    await snap('snack')
    assert.equal((await data()).food, 'feed')
    await wait('phase', 'nest')
    assert.equal((await data()).pouch, '')
    assert.equal((await data()).seeds, '19')
    console.log('从颊囊取出瓜子，在窝内咀嚼后睡着，没有再次消耗食盆库存')
    await page.reload()
    await action('idle')
    await page.waitForFunction(() => window.camera)
    const soil = () => point('soil-pot', [-4.12,0.51,1.26])
    await page.mouse.click(...(await soil()))
    await page.waitForFunction(() => Number(document.body.dataset.soil) >= 99)
    await page.mouse.click(...(await soil()))
    await action('dig')
    await pause(2900)
    await snap('dig')
    assert(Number((await data()).soil) < 93)
    await page.mouse.click(...(await point('soil-pot', [-4.88,0.41,1.46])))
    await page.waitForFunction(() => Number(document.body.dataset.soil) >= 99)
    console.log('点击土盆添土、进入土盆刨土、再添土通过')
    await page.reload()
    await action('idle')
  }
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession)
  const remote = (m, a) => page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [m, a])
  const { position: h } = await remote('get_transform', { device: 'headset' })
  const device = 'hand-right'
  const pose = (poseId) => remote('set_hand_pose', { device, poseId })
  const move = async ([x, y, z], anchor = 'index-tip') =>
    remote('set_transform', {
      device,
      position: { x: h.x + x, y: h.y + y, z: h.z + z },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
      anchor,
    })
  const pos = (name, x = 0, y = 0, z = 0) =>
    page.evaluate(
      ([name, x, y, z]) => {
        const obj = scene.getObjectByName(name)
        return obj.localToWorld(obj.position.clone().set(x, y, z)).toArray()
      },
      [name, x, y, z],
    )
  const away = () => move([0.23, -0.11, -0.34])
  await pose('point')
  await away()
  await pause(380)
  await remote('select', { device })
  await page.waitForFunction(() => scene.getObjectByName('care-panel').visible)
  await pause(500)
  const pinch = async (at) => {
    await move(at)
    await pause(100)
    await pose('pinch')
    await move(at)
    await pause(260)
  }
  const release = async () => {
    await pose('point')
    await pause(170)
    await away()
    await pause(250)
  }
  const place = async (name, phase) => {
    await pinch(await pos('mouth'))
    await action('carry')
    await move(await pos(name, 0, 1.5, 0.43))
    await wait('phase', phase, 2800)
    await release()
  }
  await pinch(await pos('soil-pot', 0, 0.5, 0))
  await release()
  await wait('soil', '100', 2500)
  await place('running-wheel', 'rim')
  await action('wheel')
  await pause(720)
  await snap('wheel')
  const [x, y] = await pos('wheel')
  await move([x, y, -0.23], 'target-ray')
  await pause(280)
  await pose('pinch')
  await pause(230)
  await release()
  await action('idle')
  await place('soil-pot', 'pot')
  await action('dig')
  await pause(1730)
  await snap('pot')
  assert(Number((await data()).soil) < 95)
  console.log('IWER 捏合添土、放入跑轮自主开跑、放进土盆刨土通过')
  await place('running-wheel', 'rim')
  await action('decline')
  await wait('mood', '生气', 2000)
  await snap('refuse')
  await action('idle')
  await snap('angry')
  assert(await page.evaluate(() => scene.getObjectByName('angry-brow').visible))
  console.log('重复抓起后生气，拒绝跑轮，自己走回垫子通过')
  await page.evaluate(() => sim.activeSession.end())
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('failure')
  console.log(await data(), errors)
  throw e
} finally {
  await browser.close()
  await server?.close()
}
