import { preview } from 'vite'

// 允许开发者在本机打开花园的同时跑独立的 Chrome 回归。
export async function gardenServer() {
  const response = await fetch('http://localhost:5173/vision_mr').catch(() => null)
  if (response?.ok && (await response.text()).includes('id="binoculars"')) return null
  return preview({ preview: { port: 5173, strictPort: true } })
}
