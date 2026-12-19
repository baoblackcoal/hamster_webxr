import assert from 'node:assert/strict'

// 以跟踪食指抵达头部内部为极端输入。直接在实际渲染的指节和掌心网格上取样，
// 区分手势坐标与虚拟手碰撞后的位置。
export async function checkContact(page, call, h, shot) {
  const device = 'hand-right'
  const timed = async (ms = 370) => page.waitForTimeout(ms)
  const place = async (dx, dy, dz, pose = 'point') => {
    const [x, y, z] = await page.evaluate(() => {
      const head = scene.getObjectByName('mochi-head')
      return head.getWorldPosition(head.position.clone()).toArray()
    })
    await call('xr_set_hand_pose', { device, poseId: pose })
    await call('xr_set_transform', {
      device,
      anchor: 'index-tip',
      position: { x: h.x + x + dx, y: h.y + y + dy, z: h.z + z + dz },
      orientation: { pitch: 0, yaw: 0, roll: 0 },
    })
    await timed()
  }
  const state = () =>
    page.evaluate(() => {
      const head = scene.getObjectByName('mochi-head')
      const hands = scene.children.filter((o) => o.children[0]?.isInstancedMesh)
      const hand = hands[1]
      const m = head.matrix.clone(),
        p = head.position.clone()
      let min = Infinity,
        tip = Infinity
      for (const mesh of hand.children.slice(0, 2)) {
        const points = mesh.geometry.attributes.position
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          const r = p.setFromMatrixScale(m).x
          const fingerTip = Math.abs(r - 0.00756) < 0.00001
          m.premultiply(mesh.matrixWorld)
          for (let j = 0; j < points.count; j++) {
            head.worldToLocal(p.fromBufferAttribute(points, j).applyMatrix4(m))
            const dist = Math.hypot(p.x, p.y - 0.074, p.z)
            min = Math.min(min, dist)
            if (fingerTip) tip = Math.min(tip, dist)
          }
        }
      }
      return { min, tip, offset: hand.position.length(), mode: document.body.dataset.action }
    })
  for (const [x, y, z] of [
    [0, 0, 0.12],
    [0, 0.12, 0],
    [0.12, 0, 0],
  ]) {
    await place(x, y, z)
    await place(x * 0.24, y * 0.24, z * 0.24)
    const test = await state()
    console.log('手指深压方向', [x, y, z], test)
    assert(test.offset > 0.003 && test.min >= 0.555 && test.tip < 1.55)
    if (z) await shot('surface')
    await place(x, y, z)
    assert((await state()).offset < 0.001)
  }
  await place(0, 0, 0.018)
  await place(0, 0, 0.018, 'pinch')
  await page.waitForSelector('body[data-action=carry]', { timeout: 4200 })
  await timed(650)
  const grab = await state()
  console.log('捏住时的接触距离', grab)
  assert(grab.min >= 0.555 && grab.offset > 0.004)
  await shot('grip')
  await call('xr_set_hand_pose', { device, poseId: 'point' })
  await place(0.18, 0.12, 0.12)
  await page.waitForSelector('body[data-action=idle]')
  console.log('MR 触摸、深压、抓取、释放通过')
}
