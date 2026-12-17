import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { PNG } from 'pngjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const results = []
try {
  for (const channel of ['chrome', 'msedge']) {
    const browser = await chromium.launch({ channel })
    try {
      const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1440, height: 960 } })
      page.setDefaultTimeout(10000)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(server.resolvedUrls.local[0])
      const button = (name) => page.getByRole('button', { name, exact: true })
      await button('项目').click()
      await page.locator('#import').setInputFiles('tests/fixtures/all-v2.json')
      await button('导入为新项目').click()
      await page.getByText('已保存到本地').waitFor()
      await page.reload()
      await page.getByLabel('预览主题').waitFor()
      assert.equal(await page.getByLabel('预览主题').inputValue(), 'dark')
      assert.equal(await page.getByLabel('预览设备').inputValue(), 'android')
      await page.context().setOffline(true)
      await button('导出作品').click()
      await button('生成作品').click()
      const [download] = await Promise.all([page.waitForEvent('download'), button('下载作品').click()])
      const data = readFileSync(await download.path())
      const png = PNG.sync.read(data)
      assert.deepEqual([png.width, png.height], [824, 1784])
      assert.deepEqual(errors, [])
      results.push({
        channel,
        version: browser.version(),
        width: png.width,
        height: png.height,
        sha256: createHash('sha256').update(data).digest('hex'),
      })
    } finally {
      await browser.close()
    }
  }
  console.log(results)
  writeFileSync('docs/cross-browser.json', JSON.stringify(results, null, 2) + '\n')
} finally {
  await server.close()
}
