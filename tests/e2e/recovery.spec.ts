import { test, expect } from './base'
import { button, getFile } from './actions'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
test('AC14 · no H.264 support → playable VP8 WebM', async ({ page }, info) => {
  await page.addInitScript(() => {
    const check = VideoEncoder.isConfigSupported.bind(VideoEncoder)
    VideoEncoder.isConfigSupported = async (cfg) =>
      cfg.codec.startsWith('avc') ? { supported: false, config: cfg } : check(cfg)
  })
  await page.goto('/')
  await button(page, '导出作品').click()
  await page.getByLabel('导出范围').selectOption('video')
  await page.getByLabel('倍率').selectOption('1')
  await page.getByLabel('视频速度').selectOption('2')
  await expect(page.getByLabel('视频格式')).toHaveValue('vp8')
  await button(page, '生成作品').click()
  const file = info.outputPath('fallback.webm')
  writeFileSync(file, await getFile(page, '下载作品'))
  const result = execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], {
    encoding: 'utf8',
  })
  expect(JSON.parse(result).streams[0].codec_name).toBe('vp8')
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 'null', '-'])
})
test('AC10 · 60% and 120% do not affect the file; project copy and delete', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 922 })
  await page.goto('/')
  await expect(page.locator('.zoom')).toHaveText('80%')
  for (let i = 0; i < 2; i++) await button(page, '缩小').click()
  await expect(page.locator('.zoom')).toHaveText('60%')
  const exportPng = async () => {
    await button(page, '导出作品').click()
    await button(page, '生成作品').click()
    const file = await getFile(page, '下载作品')
    await page.keyboard.press('Escape')
    return file
  }
  const before = await exportPng()
  for (let i = 0; i < 6; i++) await button(page, '放大').click()
  await expect(page.locator('.zoom')).toHaveText('120%')
  expect((await exportPng()).equals(before)).toBeTruthy()
  await button(page, '项目').click()
  await button(page, '另存副本').click()
  await page.getByLabel('项目名称').fill('我的副本')
  await button(page, '确认').click()
  await expect(button(page, '我的副本')).toBeVisible()
  await button(page, '项目').click()
  await button(page, '删除项目 我的副本').click()
  await expect(page.getByText(/确认删除本地项目/)).toContainText('我的副本')
  await button(page, '确认删除').click()
  await expect(button(page, '周末露营计划')).toBeVisible()
})
