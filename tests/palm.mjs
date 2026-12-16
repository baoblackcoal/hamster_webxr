import { launchChrome } from './chrome.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'

const server = process.env.SITE ? null : await preview({ preview: { port: 4199, strictPort: true } })
const browser = await launchChrome()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: o }) => {
      if (o.isScene) window.scene = o
    })
    window.stages = []
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        // 迎人观望也会写入 phase，这里只记录捧起旅程。
        if (document.body.dataset.action !== 'hold') return
        const phase = document.body.dataset.phase
        if (phase && phase !== stages.at(-1)) stages.push(phase)
      }).observe(document.body, { attributes: true, attributeFilter: ['data-phase'] }),
    )
  })
  await page.goto(process.env.SITE || 'http://localhost:4199/')
  await page.waitForSelector('body[data-action=idle]')
  await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
  await page.evaluate(() => {
    window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
    sim.installRuntime({ forceInstall: true })
    sim.primaryInputMode = 'hand'
  })
  const wait = (ms) => page.waitForTimeout(ms)
  const snap = (id) => page.screenshot({ path: 'test-output/palm-' + id + '.png' })
  const phase = (id) => page.waitForSelector('body[data-phase="' + id + '"]', { timeout: 11000 })
  const state = (id) => page.waitForSelector('body[data-action="' + id + '"]', { timeout: 11000 })
  const remote = (method, args) => page.evaluate(([m, a]) => sim.remote.dispatch(m, a), [method, args])
  await page.click('#mr')
  await page.waitForFunction(() => sim.activeSession)
  const { position: h } = await remote('get_transform', { device: 'headset' })
  const left = 'hand-left',
    right = 'hand-right'
  const present = async (device, palm, poseId = 'open', x = 0.13, y = -0.117, z = -0.388) => {
    await remote('set_hand_pose', { device, poseId })
    await remote('set_transform', {
      device,
      anchor: 'grip',
      position: { x: h.x + (device === left ? -x : x), y: h.y + y, z: h.z + z },
      orientation: { fingers: 'forward', palm },
    })
  }
  const check = async (device) => {
    const { joints, axes } = await remote('get_hand_state', { device, joints: 'all' })
    const joint = (name) => new Vector3().copy(joints[name].position)
    const index = joint('index-finger-phalanx-proximal'),
      pinky = joint('pinky-finger-phalanx-proximal'),
      wrist = joint('wrist')
    const forward = index.clone().lerp(pinky, 0.5).sub(wrist).normalize()
    const normal = index
      .clone()
      .sub(pinky)
      .cross(forward)
      .normalize()
      .multiplyScalar(device === left ? -1 : 1)
    const tips = ['index', 'middle', 'ring', 'pinky'].map((n) =>
      Math.round(
        1000 *
          joint(n + '-finger-tip')
            .sub(joint(n + '-finger-phalanx-proximal'))
            .dot(forward),
      ),
    )
    console.log(
      device,
      'IWER 掌向',
      axes.palm.y.toFixed(2),
      '关节掌向',
      normal.y.toFixed(2),
      '手指延伸 mm',
      tips,
    )
  }
  const quiet = async () =>
    assert.notEqual(await page.getAttribute('body', 'data-action'), 'hold', '意外发起捧起')
  const landed = async (device) => {
    await phase('palm')
    await wait(450)
    const distance = await page.evaluate((device) => {
      const world = scene.children.find((o) => Math.abs(o.scale.x - 0.062) < 0.001)
      const pet = world.children.find(
        (o) => o.children.length === 2 && o.children[0]?.material?.transparent && o.children[1]?.isGroup,
      ).children[1]
      const hands = scene.children.filter((o) => o.children[0]?.isInstancedMesh)
      const matrix = world.matrix.clone()
      hands[device === 'hand-left' ? 0 : 1].children[0].getMatrixAt(0, matrix)
      const palm = world.position.clone().setFromMatrixPosition(matrix)
      palm.y += 0.35 * world.scale.y
      return palm.distanceTo(pet.getWorldPosition(world.position.clone()))
    }, device)
    assert(distance < 0.02, '未落在发出邀请的掌心 ' + distance)
    console.log(device, '承托位置偏差 mm', Math.round(distance * 1000))
    await snap(device)
  }
  await present(right, 'down')
  await present(left, 'down')
  await wait(650)
  await remote('select', { device: right })
  await wait(1100)
  await check(right)
  await quiet()
  await present(left, 'up', 'fist')
  await wait(850)
  await check(left)
  await quiet()
  await present(left, 'down')
  await present(right, 'up')
  await wait(190)
  await present(right, 'down')
  await wait(700)
  await quiet()
  console.log('手背朝上、握拳、快速翻手均未触发')
  await present(right, 'up')
  await wait(290)
  await check(right)
  await snap('invite')
  await phase('floor')
  await snap('approach')
  await landed(right)
  assert.deepEqual((await page.evaluate(() => stages)).slice(0, 5), [
    'approach',
    'down',
    'floor',
    'onto',
    'palm',
  ])
  await present(left, 'up')
  await wait(900)
  await landed(right)
  await present(right, 'up', 'pinch')
  await wait(350)
  await present(right, 'up')
  await state('idle')
  await wait(1150)
  await quiet()
  console.log('双手同时摊开不换手，放下后保持摊开不重复召唤')
  await present(right, 'down')
  await present(left, 'down')
  await wait(480)
  await present(right, 'up')
  await phase('approach')
  await present(right, 'down')
  await state('idle')
  console.log('途中翻手取消邀请通过')
  await present(left, 'up')
  await phase('approach')
  await remote('set_connected', { device: left, connected: false })
  await state('idle')
  await remote('set_connected', { device: left, connected: true })
  await present(left, 'down')
  await wait(500)
  console.log('邀请途中失去追踪，自动返回通过')
  await present(left, 'up')
  await check(left)
  await landed(left)
  await page.evaluate(() => sim.activeSession.end())
  await page.waitForSelector('body:not(.immersive)')
  assert.deepEqual(errors, [])
  console.log('左右手无需捏合即可邀请栗子上手，退出恢复通过')
} finally {
  await browser.close()
  if (server) await server.close()
}
