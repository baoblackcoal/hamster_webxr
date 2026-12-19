import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BrowserHub, buildMcpServer, VERSION, WS_OPEN } from '@iwer/extension-bridge'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

// 使用官方 MCP 服务和独立测试页。浏览器端只连接本次启动的 IWER，不占用用户插件的端口。
export async function gardenMcp(page, live = false) {
  const hub = new BrowserHub()
  const server = buildMcpServer({ hub, version: VERSION })
  const client = new Client({ name: 'garden-quest', version: '1.0.0' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const browser = {
    readyState: WS_OPEN,
    async send(data) {
      const { id, method, params } = JSON.parse(data)
      try {
        const result =
          method === 'screenshot'
            ? {
                imageData: (await page.screenshot({ type: 'jpeg', quality: 94 })).toString(
                  'base64',
                ),
                format: 'jpeg',
              }
            : await page.evaluate(
                ([name, args]) => sim.remote.dispatch(name, args),
                [method, params],
              )
        hub.onBrowserMessage(browser, JSON.stringify({ id, result }))
      } catch (error) {
        hub.onBrowserMessage(browser, JSON.stringify({ id, error: error.message }))
      }
    },
  }
  hub.addBrowser(browser)
  await server.connect(b)
  await client.connect(a)
  const { tools } = await client.listTools()
  console.log('MCP', client.getServerVersion(), tools.length, '个工具')
  const call = async (name, args = {}) => {
    const answer = await client.callTool({ name, arguments: args })
    const block = answer.content[0]
    if (answer.isError) throw Error(name + ' ' + block.text)
    return block.type === 'image' ? Buffer.from(block.data, 'base64') : JSON.parse(block.text)
  }
  const shot = async (id) =>
    writeFile(
      'test-output/vision-mr-' + id + '.jpg',
      await call('browser_screenshot', { maxWidth: 1440 }),
    )
  try {
    await mkdir('test-output', { recursive: true })
    await page.addScriptTag({ path: 'node_modules/iwer/build/iwer.min.js' })
    await page.evaluate(() => {
      window.sim = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false })
      sim.installRuntime({ forceInstall: true })
      const stroke = CanvasRenderingContext2D.prototype.fillText
      window.words = new Set()
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        if (this.canvas === scene.getObjectByName('vision-panel')?.material.map.image) {
          if (args[0] === '栗子的视野') words.clear()
          words.add(args[0])
        }
        return stroke.apply(this, args)
      }
    })
    await page.click('#mr')
    await page.waitForFunction(() => sim.activeSession)
    const status = await call('xr_get_session_status')
    assert(status.sessionActive && status.sessionMode === 'immersive-ar')
    await call('xr_set_input_mode', { mode: 'hand' })
    const { position: h } = await call('xr_get_transform', { device: 'headset' })
    async function hand(side, palm, poseId = 'open') {
      const device = 'hand-' + side
      await call('xr_set_hand_pose', { device, poseId })
      await call('xr_set_transform', {
        device,
        anchor: 'grip',
        position: { x: h.x + (side === 'left' ? -0.13 : 0.13), y: h.y - 0.14, z: h.z - 0.388 },
        orientation: { fingers: 'forward', palm },
      })
    }
    await hand('right', 'down')
    await hand('left', 'down')
    await page.waitForTimeout(950)
    assert(await page.evaluate(() => !scene.getObjectByName('vision-panel')?.visible))
    const preview = await page.evaluate(() => {
      const rim = scene.getObjectByName('platform-preview')
      return [rim.parent.visible, rim.scale.x * 2, rim.scale.y * 2]
    })
    assert(
      preview[0] && Math.abs(preview[1] - 1.103) < 0.003 && Math.abs(preview[2] - 0.955) < 0.003,
    )
    await shot('placement')
    await call('xr_select', { device: 'hand-right', duration: 0.16 })
    await page.waitForFunction(
      () =>
        scene.getObjectByName('vision-panel')?.visible &&
        scene.getObjectByName('care-panel')?.visible,
    )
    await page.waitForSelector('body[data-host=true]')
    assert(await page.evaluate(() => !scene.getObjectByName('platform-preview').parent.visible))
    console.log('MR 放置轮廓宽、深（米）', preview.slice(1), '放置后隐藏')
    const position = () =>
      page.evaluate(() => scene.getObjectByName('vision-panel').matrixWorld.toArray())
    const start = await position()
    await page.evaluate(() => {
      const panel = scene.getObjectByName('vision-panel')
      window.samples = [new Set(), new Set()]
      const after = scene.onAfterRender
      scene.onAfterRender = function (renderer, scene, camera, ...args) {
        after.call(this, renderer, scene, camera, ...args)
        if (camera.name !== 'eye-view') return
        const rt = renderer.getRenderTarget()
        const index = panel.children.findIndex((o) => o.material.map === rt.texture)
        if (index < 0 || samples[index].size >= 3) return
        const data = new Uint8Array(320 * 180 * 4)
        renderer.readRenderTargetPixels(rt, 0, 0, 320, 180, data)
        if (new Set(data).size > 12)
          samples[index].add(data.reduce((v, p) => Math.imul(v ^ p, 16777619), 1))
      }
    })
    await page.waitForFunction(
      () => samples.every((s) => s.size >= 2) && [...samples[0]].some((x) => !samples[1].has(x)),
    )
    await call('xr_set_transform', {
      device: 'headset',
      position: { x: h.x + 0.05, y: h.y - 0.04, z: h.z },
      orientation: { pitch: 5, yaw: 8, roll: 0 },
    })
    await page.waitForTimeout(450)
    assert.deepEqual(await position(), start)
    await call('xr_set_transform', {
      device: 'headset',
      position: h,
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    })
    if (live)
      await page.waitForFunction(
        () => document.body.dataset.fast === 'ready' && document.body.dataset.slow === 'ready',
        null,
        { timeout: 40000 },
      )
    await page.waitForFunction(
      () =>
        words.has('动作：') &&
        words.has('目标：') &&
        ['#brain b', '#nearby', '#reflex', '#wish', '#time-left'].every((sel) =>
          words.has(document.querySelector(sel).textContent),
        ),
    )
    console.log('双眼纹理变化、锚点、面板文字通过', await page.evaluate(() => [...words]))
    if (live)
      await page.waitForFunction(() =>
        ['#task-goal', '#task-result'].every((sel) => {
          const text = document.querySelector(sel).textContent
          return text && words.has(text)
        }),
      )
    await shot('monitor')
    if (live) {
      // 走近面板拍下两个窗口，等待下一次推理时仍能读到上一条动作。
      await call('xr_set_transform', {
        device: 'headset',
        position: { x: h.x, y: h.y + 0.15, z: h.z - 0.47 },
        orientation: { pitch: 14, yaw: 0, roll: 0 },
      })
      await page.waitForFunction(
        () =>
          document.body.dataset.fast === 'pending' &&
          words.has(document.querySelector('#reflex').textContent),
        null,
        { timeout: 42000 },
      )
      await shot('close')
      await call('xr_set_transform', {
        device: 'headset',
        position: h,
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      })
    }
    if (process.argv.includes('--contact')) {
      const { checkContact } = await import('./contact-mcp.mjs')
      await checkContact(page, call, h, shot)
      await call('xr_end_session')
      return
    }
    if (process.argv.includes('--timer') || process.argv.includes('--supplies')) {
      const device = 'hand-right'
      const target = (id) =>
        page.evaluate((id) => {
          const button = scene.getObjectByName('care-panel').getObjectByName(id)
          const { x, y, z } = button.getWorldPosition(button.position.clone())
          return { x, y, z }
        }, id)
      await call('xr_set_hand_pose', { device, poseId: 'point' })
      await call('xr_set_transform', {
        device,
        position: { x: h.x + 0.16, y: h.y + 0.06, z: h.z - 0.26 },
      })
      await call('xr_look_at', { device: 'headset', target: await target('wheel') })
      async function press(id) {
        await call('xr_look_at', { device, target: await target(id) })
        await page.waitForTimeout(350)
        await call('xr_select', { device, duration: 0.16 })
        await page.waitForTimeout(470)
      }
      if (process.argv.includes('--supplies')) {
        assert.equal(await page.getAttribute('body', 'data-seeds'), '0')
        const water = () =>
          page.evaluate(
            () => scene.getObjectByName('pickup-water').getObjectByName('liquid').visible,
          )
        assert.equal(await water(), false)
        await shot('no-supplies')
        await press('water')
        assert.equal(await water(), true)
        await press('feed')
        assert.equal(await page.getAttribute('body', 'data-seeds'), '5')
        await shot('supplies')
        console.log('MCP 手势倒水与补充 5 颗瓜子通过')
      }
      if (process.argv.includes('--timer')) {
        const initial = await page.inputValue('#model-duration')
        assert(['3', '9'].includes(initial))
        await press('time-plus')
        await shot('duration')
        assert.equal(await page.inputValue('#model-duration'), initial === '3' ? '9' : '18')
        await press('model-toggle')
        assert.equal(await page.getAttribute('body', 'data-timer'), 'paused')
        await press('time-minus')
        assert.equal(await page.inputValue('#model-duration'), initial)
        await press('model-toggle')
        assert.equal(await page.getAttribute('body', 'data-timer'), 'running')
        console.log('MCP 手指换档、暂停、继续通过')
      }
      await call('xr_set_transform', {
        device: 'headset',
        position: h,
        orientation: { pitch: 0, yaw: 0, roll: 0 },
      })
      await hand('right', 'down')
    }
    for (const side of ['left', 'right']) {
      await hand(side, 'up')
      await page.waitForSelector('body[data-phase=palm]', { timeout: 35000 })
      await page.waitForTimeout(450)
      const error = await page.evaluate((side) => {
        if (scene.getObjectByName('palm-menu')) throw Error('仍存在掌心控件')
        const world = scene.getObjectByName('care-status').parent
        const pet = world.children.find(
          (o) =>
            o.children.length === 2 &&
            o.children[0]?.material?.transparent &&
            o.children[1]?.isGroup,
        ).children[1]
        const hands = scene.children.filter((o) => o.children[0]?.isInstancedMesh)
        const matrix = world.matrix.clone()
        hands[side === 'left' ? 0 : 1].children[0].getMatrixAt(0, matrix)
        const palm = world.position.clone().setFromMatrixPosition(matrix)
        palm.y += 0.35 * world.scale.y
        return palm.distanceTo(pet.getWorldPosition(world.position.clone()))
      }, side)
      console.log(side, '落点偏差', Math.round(error * 1000), '毫米')
      assert(error < 0.02)
      await shot(side === 'left' ? 'left' : 'palm')
      if (side === 'left') {
        await hand('right', 'up')
        await page.waitForTimeout(700)
        await hand('right', 'down')
        await hand(side, 'up', 'pinch')
        await page.waitForTimeout(450)
        await hand(side, 'down')
        await page.waitForSelector('body[data-action=idle]', { timeout: 25000 })
      }
    }
    if (!live) {
      await call('xr_end_session')
      await page.waitForFunction(
        () =>
          !scene.getObjectByName('vision-panel').visible &&
          !document.body.classList.contains('immersive'),
      )
      console.log('退出 MR 后面板已隐藏')
    }
  } catch (error) {
    console.error(await page.evaluate(() => ({ ...document.body.dataset })).catch(() => null))
    await shot('failed').catch(() => {})
    throw error
  } finally {
    await client.close()
    await server.close()
    hub.close()
  }
}
