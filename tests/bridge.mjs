import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// 直接启动项目锁定的二进制，关闭连接时同时释放子进程和本地端口。
const client = new Client({ name: 'lizi-mr-check', version: '1.0.0' })
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [resolve('node_modules/@iwer/extension-bridge/bin/iwer-bridge.mjs')],
})

async function invoke(name, args = {}) {
  const result = await client.callTool({ name, arguments: args })
  if (result.isError) throw new Error(result.content[0].text)
  if (result.content.length !== 1) throw new Error('标签页发生变化，停止测试并重新检查测试页面')
  const block = result.content[0]
  return block.type === 'image' ? Buffer.from(block.data, 'base64') : JSON.parse(block.text)
}

async function screenshot(name) {
  const data = await invoke('browser_screenshot', { maxWidth: 950 })
  await writeFile('test-output/bridge/' + name + '.jpg', data)
}
let originY = 0
const right = 'controller-right'
async function aim(x, y) {
  await invoke('xr_set_transform', {
    device: right,
    position: { x, y: y + originY, z: -0.3 },
    orientation: { pitch: 0, yaw: 0, roll: 0 },
  })
  await delay(180)
}
const select = (device = right) => invoke('xr_select', { device, duration: 0.15 })

async function run() {
  await client.connect(transport)
  const { tools } = await client.listTools()
  console.log(client.getServerVersion(), tools.length, '个 MCP 工具')
  if (!process.argv.includes('--live')) return
  await mkdir('test-output/bridge', { recursive: true })
  let status
  for (let i = 0; i < 12; i++) {
    await delay(1000)
    try {
      status = await invoke('xr_get_session_status')
      break
    } catch (error) {
      if (i === 11 || !/No Immersive Web Emulator/.test(error.message)) throw error
    }
  }
  console.log(status)
  assert(status.sessionActive && status.sessionMode === 'immersive-ar', '请先在小屋点击进入 MR')
  const { position, euler } = await invoke('xr_get_transform', { device: 'headset' })
  assert(
    Math.hypot(position.x, position.z, euler.pitch, euler.yaw, euler.roll) < 0.01,
    '复测使用默认头显姿态，请重置模拟器',
  )
  originY = position.y - 1.6
  await screenshot('start')
  await invoke('xr_set_input_mode', { mode: 'controller' })
  await aim(0, 1.51)
  await select()
  await delay(550)
  await screenshot('placed')
  await select()
  await delay(1800)
  await screenshot('pet')
  for (const [index, name, ms] of [
    [0, 'feed', 3000],
    [2, 'hold', 2800],
    [3, 'wheel', 2350],
    [4, 'sleep', 3350],
  ]) {
    await aim(
      ...{ 0: [-0.407, 1.873], 2: [-0.407, 1.775], 3: [-0.313, 1.775], 4: [-0.219, 1.824] }[index],
    )
    await select()
    await delay(ms)
    await screenshot(name)
    if (name === 'hold' || name === 'sleep') {
      await select()
      await delay(1500)
    }
  }
  const hand = 'hand-right'
  const move = (x, y, z) =>
    invoke('xr_set_transform', {
      device: hand,
      position: { x, y: y + originY, z },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    })
  await invoke('xr_set_input_mode', { mode: 'hand' })
  await invoke('xr_set_hand_pose', { device: hand, poseId: 'point' })
  await move(-0.407, 1.775, -0.34)
  await delay(350)
  await screenshot('hand-ray')
  await select(hand)
  await delay(1850)
  await screenshot('pinch')
  await move(0.09, 1.49, -0.432)
  await delay(850)
  await screenshot('move')
  await select(hand)
  await delay(1490)
  await move(0.032, 1.458, -0.63)
  await delay(1800)
  await screenshot('finger')
  await invoke('xr_set_input_mode', { mode: 'controller' })
  await aim(-0.219, 1.726)
  try {
    await select()
  } catch (error) {
    if (!/Timed out/.test(error.message)) throw error
    console.warn('退出点击未收到回执，正在核对会话状态')
  }
  await delay(800)
  assert.equal((await invoke('xr_get_session_status')).sessionActive, false)
  await screenshot('returned')
  console.log('会话已结束。请核对 test-output/bridge 中的动作截图。')
}

try {
  await run()
} finally {
  await client.close()
}
