import { ball, group, seed, cyl, ring, line, PI } from './shapes'

export const foods = { feed: '瓜子', carrot: '胡萝卜', cabbage: '白菜', water: '清水' }
export const refills = { feed: '买瓜子', carrot: '买胡萝卜', cabbage: '买白菜', water: '倒水' }

// 食盘、指尖和仓鼠爪间使用同一种模型。水装在小瓷杯中。
export function portion(parent, id) {
  const g = group(parent)
  if (id === 'feed') seed(g)
  if (id === 'carrot') {
    cyl(g, 0xff7522, 0, -0.04, 0, 0.134, 0.42, 0.024)
    ball(g, 0xff8d26, 0, 0.16, 0, 0.134, 0.045, 0.134)
    for (let i = -1; i <= 1; i++)
      ball(g, i === 0 ? 0x50943a : 0x91c843, i * 0.06, 0.253, 0, 0.041, 0.105, 0.039).rotation.z =
        -i * 0.6
    for (let i = 0; i < 2; i++)
      ball(g, 0xef5512, i * 0.06 - 0.04, 0.09 - i * 0.115, 0.108 - i * 0.026, 0.046, 0.011, 0.009)
    g.rotation.z = -0.32
  }
  if (id === 'cabbage') {
    for (let i = -1; i <= 1; i++) {
      const leaf = group(g, i * 0.056, 0, i === 0 ? 0.044 : 0)
      leaf.rotation.z = -0.45 * i
      ball(leaf, i === 0 ? 0xc7df65 : 0x78bb4a, 0, 0.07, 0, 0.112, 0.197, 0.079)
      ball(leaf, 0xf7faca, 0, -0.086, 0.025, 0.078, 0.135, 0.068)
      for (let j = -1; j <= 1; j++)
        line(leaf, 0xe6f492, 0.009, [0, -0.09, 0.086], [0, 0.05, 0.08], [j * 0.073, 0.16, 0.06])
    }
  }
  if (id === 'water') {
    cyl(g, 0x76bddd, 0, -0.04, 0, 0.21, 0.25, 0.162)
    ring(g, 0xfff6de, 0, 0.086, 0, 0.2, 0.022).rotation.x = PI / 2
    cyl(g, 0x366584, 0, 0.087, 0, 0.18, 0.005)
    const liquid = group(g)
    liquid.name = 'liquid'
    cyl(liquid, 0x47c9f0, 0, 0.091, 0, 0.18, 0.009)
    ball(liquid, 0xe6fcff, -0.081, 0.1, 0.056, 0.063, 0.007, 0.018)
    ring(g, 0xfff6de, 0.21, -0.016, 0, 0.076, 0.024)
    ball(g, 0xd5fdff, 0, 0, 0.208, 0.045, 0.061, 0.01)
  }
  return g
}
export function serving(parent, ...xyz) {
  const root = group(parent, ...xyz)
  const items = Object.entries(foods).map(([id]) => [id, portion(root, id)])
  root.show = (kind) => {
    root.visible = !!kind
    for (const [id, item] of items) item.visible = kind === id
  }
  root.show(null)
  return root
}
