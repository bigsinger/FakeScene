import { test, expect } from './base'
import { button, getFile } from './actions'
import raw from '../fixtures/prototype.json' with { type: 'json' }
import { unzipSync } from 'fflate'
import { PNG } from 'pngjs'
test('AC03 · compare real canvas text, receipts only on outgoing messages', async ({ page }) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof original>) {
      if (this.canvas.parentElement?.classList.contains('phone')) {
        const node = this.canvas
        node.dataset.labels = (node.dataset.labels ?? '') + '|' + args[0]
      }
      return original.apply(this, args)
    }
  })
  await page.goto('/')
  const canvas = page.locator('.phone canvas')
  await expect(canvas).toHaveAttribute('data-labels', /林小满/)
  expect(await canvas.getAttribute('data-labels')).not.toMatch(/在线|online|✓/)
  await canvas.evaluate((c) => c.removeAttribute('data-labels'))
  await button(page, 'WhatsApp').click()
  await expect(canvas).toHaveAttribute('data-labels', /online/)
  const text = await canvas.getAttribute('data-labels')
  for (const time of ['10:24', '10:28', '10:30']) expect(text).not.toContain(time + '  ✓')
  for (const time of ['10:27', '10:32']) expect(text).toContain(time + '  ✓✓')
})
test('AC11 · mail 8192px exact PNG, next paragraph produces ZIP without text loss', async ({ page }) => {
  const sample = structuredClone(raw)
  sample.active = 'mail'
  const mail = sample.scenes.mail
  mail.subject = '会议记录\n第一册'
  mail.address = 'a@example.com\nb@example.com\nc@example.com'
  mail.body = Array.from({ length: 139 }, (_, i) => '段落 ' + i).join('\n')
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof original>) {
      if (!this.canvas.isConnected && args[0].startsWith('段落 ')) {
        document.body.dataset.drawn = (document.body.dataset.drawn ?? '') + args[0] + '\n'
      }
      return original.apply(this, args)
    }
  })
  await page.goto('/')
  await button(page, '项目').click()
  await page
    .locator('#import')
    .setInputFiles({
      name: 'boundary.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(sample)),
    })
  await button(page, '导入为新项目').click()
  const exportMail = async () => {
    await button(page, '导出作品').click()
    await page.getByLabel('导出范围').selectOption('long')
    await page.evaluate(() => {
      delete document.body.dataset.drawn
    })
    await button(page, '生成作品').click()
    const file = await getFile(page, '下载作品')
    await page.keyboard.press('Escape')
    return file
  }
  expect(PNG.sync.read(await exportMail()).height).toBe(8192)
  const more = mail.body + '\n段落 139'
  await page.getByLabel('邮件正文').fill(more)
  const parts = unzipSync(await exportMail())
  expect(Object.keys(parts).filter((k) => k.endsWith('.png'))).toHaveLength(2)
  expect(await page.locator('body').getAttribute('data-drawn')).toEqual(more + '\n')
})
