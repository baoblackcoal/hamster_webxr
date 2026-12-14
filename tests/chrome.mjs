import { chromium } from 'playwright-core'

export function launchChrome() {
  const proxy = process.env.SITE && process.env.HTTPS_PROXY
  return chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
    proxy: proxy ? { server: proxy } : undefined,
  })
}
