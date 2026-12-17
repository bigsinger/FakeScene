import { test, expect } from './base'
import { button, getFile } from './actions'
import { preview } from 'vite'
import { PNG } from 'pngjs'
import { existsSync } from 'node:fs'
test('AC01 · production build serves under a subpath, offline after first load', async ({
  page,
  context,
}) => {
  test.skip(!existsSync('dist/index.html'), 'Run npm run build to include static distribution test')
  const host = await preview({
    base: '/fakescene/',
    preview: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  })
  try {
    const url = host.resolvedUrls!.local[0]
    const errors: string[] = []
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) errors.push(r.url())
    })
    await page.goto(url)
    await expect(page.getByText('已保存到本地')).toBeVisible()
    await context.setOffline(true)
    await page.getByLabel('对话名称').fill('离线场景')
    await button(page, '导出作品').click()
    await button(page, '生成作品').click()
    expect(PNG.sync.read(await getFile(page, '下载作品')).width).toBe(780)
    await page.keyboard.press('Escape')
    await button(page, '邮件').click()
    await expect(page.getByLabel('邮件主题')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await host.close()
  }
})
