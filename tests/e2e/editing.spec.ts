import { unzipSync } from 'fflate'
import { test, expect } from './base'
import { button, getFile } from './actions'
import { PNG } from 'pngjs'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import type { Page } from '@playwright/test'

const escape = (page: Page) => page.keyboard.press('Escape')
async function getProject(page: Page) {
  await button(page, '项目').click()
  const file = await getFile(page, '下载项目 JSON')
  await escape(page)
  return JSON.parse(file.toString())
}
async function load(page: Page, data: string) {
  await button(page, '项目').click()
  await page
    .locator('#import')
    .setInputFiles({ name: 'scene.json', mimeType: 'application/json', buffer: Buffer.from(data) })
}
test('AC05 · append 499 / 500 / 501 and undo once', async ({ page }) => {
  await page.goto('/')
  await button(page, '批量导入').click()
  await page.getByLabel('导入方式').selectOption('replace')
  await page.getByLabel('批量脚本').fill('我：测试\n'.repeat(498) + '23:59 我：最后')
  await button(page, '确认导入').click()
  await expect(page.locator('.message')).toHaveCount(499)
  await button(page, '批量导入').click()
  await page.getByLabel('批量脚本').fill('我：1\n我：2')
  await expect(button(page, '确认导入')).toBeDisabled()
  await page.getByLabel('批量脚本').fill('我：1')
  await button(page, '确认导入').click()
  await expect(page.locator('.message')).toHaveCount(500)
  expect((await getProject(page)).scenes.wechat.messages[499].displayAt).toBe('2026-12-18T00:00:00+08:00')
  await button(page, '撤销').click()
  await expect(page.locator('.message')).toHaveCount(499)
})
test('AC06 · group, edit, reorder, quote, delete and re-import', async ({ page }) => {
  await page.goto('/')
  await button(page, '成员与群聊').click()
  await button(page, '添加成员，转为群聊').click()
  await page.getByRole('textbox', { name: '成员 3', exact: true }).fill('小程')
  await button(page, '保存成员').click()
  await button(page, '编辑第 2 条消息').click()
  await page.getByLabel('发送人').selectOption({ label: '小程' })
  await page.getByLabel('引用消息').selectOption('m1')
  await button(page, '保存修改').click()
  await expect(page.locator('.message').nth(1)).toContainText('引用')
  await button(page, '第 1 条更多操作').click()
  await button(page, '删除').click()
  const json = await getProject(page)
  await load(page, JSON.stringify(json))
  await button(page, '导入为新项目').click()
  await expect(page.locator('.message').first()).toContainText('原消息已删除')
  await button(page, '第 1 条更多操作').click()
  await button(page, '下移').click()
  await expect(page.locator('.message').nth(1)).toContainText('小程')
  await button(page, '添加消息').click()
  await page.getByLabel('消息类型').selectOption('voice')
  await button(page, '添加').click()
  await expect(page.locator('.message').last()).toContainText('语音')
  const path = 'tests/visual/wechat-group.png'
  if (process.env.COLLECT === '1' && !existsSync(path)) {
    await button(page, '导出作品').click()
    await button(page, '生成作品').click()
    writeFileSync(path, await getFile(page, '下载作品'))
    await escape(page)
  }
  await button(page, '成员与群聊').click()
  await button(page, '移除小程').click()
  await expect(button(page, '保存成员')).toBeDisabled()
  await page.getByLabel(/消息改派给/).selectOption('me')
  await button(page, '确认改派并移除').click()
  await button(page, '保存成员').click()
  await expect(page.getByLabel('对话名称')).toHaveValue('林小满')
})
test('AC07/13/15 · IME, 2000 code points, playback and edit', async ({ page }) => {
  await page.goto('/')
  await button(page, '播放').click()
  await page.waitForTimeout(2400)
  await button(page, '暂停').click()
  const frame = () => page.locator('.phone canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const before = await frame()
  await page.waitForTimeout(1800)
  expect((await frame()) === before).toBe(true)
  await button(page, '编辑第 2 条消息').click()
  const field = page.getByLabel('消息正文')
  await field.fill('  ')
  await button(page, '保存修改').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await field.fill('山'.repeat(2001))
  await button(page, '保存修改').click()
  await expect(page.getByRole('alert')).toBeVisible()
  const value = 'a'.repeat(1000) + '🌊'.repeat(994) + '\n\ne\u0301你好'
  await field.fill(value)
  await field.dispatchEvent('compositionstart')
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(page.locator('dialog')).toBeVisible()
  await field.dispatchEvent('compositionend')
  await button(page, '保存修改').click()
  await expect(button(page, '播放')).toBeVisible()
  expect((await getProject(page)).scenes.wechat.messages[1].payload.text).toBe(value)
  await button(page, '外观设置').click()
  await page.getByLabel('字体大小').selectOption('large')
  await button(page, '导出作品').click()
  await page.getByLabel('导出范围').selectOption('long')
  await button(page, '生成作品').click()
  const zip = unzipSync(await getFile(page, '下载作品'))
  const manifest = JSON.parse(new TextDecoder().decode(zip['manifest.json']))
  let end = 0
  for (const p of manifest.pages) {
    expect(p.start).toBe(end)
    expect(PNG.sync.read(Buffer.from(zip[p.file])).height).toBe(p.height)
    end = p.end
  }
  expect(end).toBeGreaterThan(4096)
})
test('AC08/12 · invalid assets, deduplication, four pictures and reply', async ({ page }) => {
  await page.goto('/')
  await button(page, '朋友圈').click()
  const file = page.locator('input[type=file]')
  for (const buffer of [
    Buffer.from('fake'),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 42]),
    PNG.sync.write(new PNG({ width: 4001, height: 4000 })),
  ]) {
    await file.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer })
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.locator('.photos img')).toHaveCount(1)
  }
  for (let i = 0; i < 3; i++) {
    await file.setInputFiles('src/art/faces.jpg')
    await expect(page.locator('.photos img')).toHaveCount(i + 2)
  }
  await button(page, '添加评论').click()
  await page.getByLabel('回复对象').last().selectOption('c1')
  const p = await getProject(page)
  expect(Object.keys(p.assets)).toHaveLength(4)
  expect(p.scenes.moments.comments[1].replyTo).toBe('c1')
  const positions = await page.locator('.phone canvas').evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!
    function colored(x: number, y: number) {
      const [r, g, b] = ctx.getImageData(2 * x, 2 * y, 1, 1).data
      return Math.min(r, g, b) < 245
    }
    return [
      colored(105, 265),
      colored(215, 265),
      colored(315, 265),
      colored(105, 365),
      colored(215, 365),
      colored(315, 365),
    ]
  })
  expect(positions).toEqual([true, true, false, true, true, false])
})
test('AC09 · backup validation is atomic', async ({ page }) => {
  await page.goto('/')
  const file = readFileSync('tests/fixtures/v1.json', 'utf8')
  await load(page, file)
  await button(page, '导入为新项目').click()
  await expect(page.locator('.message')).toHaveCount(3)
  for (const text of [
    '{',
    '{"__proto__":{}}',
    file.replace('"camp"', '"https://example.com/x"'),
    readFileSync('tests/fixtures/v99.json', 'utf8'),
  ]) {
    await load(page, text)
    await expect(page.getByRole('alert')).toBeVisible()
    await escape(page)
    await expect(page.locator('.message')).toHaveCount(3)
  }
  const p = await getProject(page)
  delete p.assets[Object.keys(p.assets)[0]]
  await load(page, JSON.stringify(p))
  await expect(page.getByRole('alert')).toContainText('scenes.wechat')
})
test('AC16 · four phases and plain text email', async ({ page }) => {
  await page.goto('/')
  await button(page, '来电').click()
  const snap = () => page.locator('.phone canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  for (const phase of ['incoming', 'outgoing', 'active', 'ended']) {
    await page.getByLabel('通话状态').selectOption(phase)
    await page.getByLabel('通话时长（秒）').fill('5')
    const first = await snap()
    await page.getByLabel('通话时长（秒）').fill('122')
    expect(first === (await snap())).toBe(['incoming', 'outgoing'].includes(phase))
  }
  await button(page, '邮件').click()
  const str = '<img src="https://example.com/test"> & "数据"'
  await page.getByLabel('发件地址').fill(str)
  expect((await getProject(page)).scenes.mail.address).toBe(str)
  expect(await page.locator('img[src^=https]').count()).toBe(0)
})
test('AC18 · concurrent edits cannot overwrite later revision', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByText('已保存到本地')).toBeVisible()
  const b = await context.newPage()
  await b.goto('/')
  await expect(b.getByText('已保存到本地')).toBeVisible()
  await page.getByLabel('对话名称').fill('甲')
  await expect(page.getByText('已保存到本地')).toBeVisible()
  await b.getByLabel('对话名称').fill('乙')
  await expect(b.getByRole('alert')).toContainText('未保存')
  await button(b, '加载新版本').click()
  await expect(b.getByLabel('对话名称')).toHaveValue('甲')
})
test('AC18 · quota failure keeps edits and supports backup', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'projects') throw new DOMException('quota', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('仅本次会话')
  await page.getByLabel('对话名称').fill('临时草稿')
  expect((await getProject(page)).scenes.wechat.title).toBe('临时草稿')
})
