import { test, expect } from './base'
import { PNG } from 'pngjs'
import { createHash } from 'node:crypto'
import { button, getFile } from './actions'
test('AC01/15 · desktop and responsive navigation', async ({ page, origin }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text())
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('blob:') && !r.url().startsWith('data:'))
      errors.push(r.url())
  })
  await page.goto('/')
  await expect(page).toHaveTitle('FakeScene · 社交场景模拟器')
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  await expect(page.getByText('已保存到本地')).toBeVisible()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 960 : 844 })
    await expect(page.locator('canvas')).toBeVisible()
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.screenshot({ path: 'test-results/ui-' + width + '.png' })
    if (width < 900) {
      await button(page, '编辑').click()
      await expect(page.getByLabel('对话名称')).toBeVisible()
      await button(page, '模板').click()
      await button(page, '微信').click()
      await button(page, '预览').click()
    }
  }
  expect(errors).toEqual([])
})
test('AC02/04/10/19 · change, script, undo, backup and download', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('.message')).toHaveCount(5)
  await context.setOffline(true)
  await button(page, '批量导入').click()
  await page
    .getByLabel('批量脚本')
    .fill(
      '10:24 林小满：这周末去露营吧？\n10:27 我：好呀，几点出发？\n10:30 林小满：八点，在公园门口见。\n我：收到，我带相机。',
    )
  await button(page, '确认导入').click()
  await expect(page.locator('.message')).toHaveCount(9)
  await button(page, '撤销').click()
  await expect(page.locator('.message')).toHaveCount(5)
  await button(page, '重做').click()
  await expect(page.locator('.message')).toHaveCount(9)
  await button(page, '批量导入').click()
  await page.getByLabel('导入方式').selectOption('replace')
  await page.getByLabel('批量脚本').fill('未知：你好')
  await expect(page.getByRole('alert')).toContainText('第 1 行')
  await expect(button(page, '确认导入')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(button(page, '批量导入')).toBeFocused()
  await page.getByLabel('对话名称').fill('小程')
  await button(page, '邮件').click()
  await page.getByLabel('邮件主题').fill('测试邮件标题')
  await button(page, '微信').click()
  await expect(page.getByLabel('对话名称')).toHaveValue('小程')
  await button(page, '项目').click()
  const backup = JSON.parse((await getFile(page, '下载项目 JSON')).toString())
  expect(backup.scenes.wechat.messages).toHaveLength(9)
  expect(backup.scenes.mail.subject).toBe('测试邮件标题')
  await page.keyboard.press('Escape')
  for (const device of ['ios', 'android']) {
    await page.getByLabel('预览设备').selectOption(device)
    await button(page, '导出作品').click()
    if (device === 'android') await page.getByLabel('倍率').selectOption('3')
    await button(page, '生成作品').click()
    const png = await getFile(page, '下载作品')
    const { width, height } = PNG.sync.read(png)
    expect([width, height]).toEqual(device === 'ios' ? [780, 1688] : [1236, 2676])
    const manifest = JSON.parse((await getFile(page, '另存导出清单')).toString())
    expect(manifest.outputSha256).toBe(createHash('sha256').update(png).digest('hex'))
    expect(JSON.stringify(manifest)).not.toContain('小程')
    await page.keyboard.press('Escape')
  }
  await expect(page.getByText('已保存到本地')).toBeVisible()
  await context.setOffline(false)
  await page.reload()
  await expect(page.locator('.message')).toHaveCount(9)
  await expect(page.getByLabel('对话名称')).toHaveValue('小程')
})
