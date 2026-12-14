// 通过 Three.js 观察事件读取实际菜单，瞄准时使用 IWER 的绝对坐标。
export async function observeMenu(page) {
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    __THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.scene = detail
    })
  })
}

export async function menuPoint(page, id) {
  return page.evaluate((id) => {
    const menu = scene.getObjectByName('care-panel')
    const button = menu.getObjectByName(id)
    return button.getWorldPosition(menu.position.clone()).toArray()
  }, id)
}

export function aimMenu(page, remote, head) {
  return async (id, device = 'hand-right', look = false) => {
    const [x, y, z] = await menuPoint(page, id)
    const target = { x: x + head.x, y: y + head.y, z: z + head.z }
    if (look) await remote('look_at', { device: 'headset', target })
    await remote('set_transform', {
      device,
      position: {
        x: head.x + (device.endsWith('left') ? -0.16 : 0.16),
        y: head.y + 0.06,
        z: head.z - 0.26,
      },
      anchor: 'target-ray',
    })
    await remote('look_at', { device, target })
  }
}
