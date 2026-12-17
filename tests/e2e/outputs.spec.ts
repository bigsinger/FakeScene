import { test, expect } from './base'
import { PNG } from 'pngjs'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { unzipSync } from 'fflate'
import type { Page } from '@playwright/test'
import { button, getFile } from './actions'
const cases = [
  ['wechat', '微信'],
  ['whatsapp', 'WhatsApp'],
  ['telegram', 'Telegram'],
  ['imessage', 'iMessage'],
  ['chatgpt', 'ChatGPT'],
  ['moments', '朋友圈'],
  ['instagram', 'Instagram'],
  ['mail', '邮件'],
  ['call', '来电'],
]
function evidence(path: string, data: Buffer) {
  if (process.env.COLLECT === '1' && !existsSync(path)) {
    mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
    writeFileSync(path, data, { flag: 'wx' })
  }
}
async function output(page: Page) {
  await button(page, '生成作品').click()
  const ready = button(page, '下载作品')
  await expect(ready.or(page.locator('dialog [role="alert"]'))).toBeVisible({ timeout: 90000 })
  if (!(await ready.isVisible())) throw Error(await page.locator('dialog').innerText())
  return getFile(page, '下载作品')
}
async function save(page: Page, data: Buffer, name: string) {
  const meta = await getFile(page, '另存导出清单')
  expect(JSON.parse(meta.toString()).outputSha256).toBe(createHash('sha256').update(data).digest('hex'))
  evidence('samples/' + name, data)
  evidence('samples/' + name + '.manifest.json', meta)
}
test('AC17/20 · 26 screen PNGs, 8 long PNGs and all scenes JSON', async ({ page }) => {
  test.setTimeout(240000)
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto('/')
  let count = 0
  for (const [id, title] of cases) {
    await button(page, title).click()
    const devices = ['wechat', 'whatsapp', 'telegram', 'mail'].includes(id) ? ['ios', 'android'] : ['ios']
    for (const device of devices) {
      if (devices.length > 1) await page.getByLabel('预览设备').selectOption(device)
      let light: Buffer | undefined
      for (const theme of ['light', 'dark']) {
        await page.getByLabel('预览主题').selectOption(theme)
        await button(page, '导出作品').click()
        const data = await output(page)
        const { width, height, data: pixels } = PNG.sync.read(data)
        expect([width, height]).toEqual(device === 'ios' ? [780, 1688] : [824, 1784])
        const mark = pixels.subarray((height - 76) * width * 4, (height - 32) * width * 4)
        expect(new Set(mark).size).toBeGreaterThan(10)
        const file = 'tests/visual/screens/' + id + '-' + device + '-' + theme + '.png'
        evidence(file, data)
        if (process.platform === 'win32' && process.env.SKIP_PIXELS !== '1') {
          expect(pixels.equals(PNG.sync.read(readFileSync(file)).data), file).toBeTruthy()
        }
        if (theme === 'light') light = pixels
        else expect(pixels.equals(light!)).toBeFalsy()
        count++
        if (device === 'ios' && theme === 'light' && id !== 'call') {
          if (id === 'wechat') await save(page, data, 'wechat.png')
          await page.getByLabel('导出范围').selectOption('long')
          const long = PNG.sync.read(await output(page))
          expect(long.width).toBe(width)
          expect(long.height).toBeGreaterThan(300)
        }
        await page.keyboard.press('Escape')
      }
    }
  }
  expect(count).toBe(26)
  expect(failures).toEqual([])
  await button(page, '微信').click()
  await button(page, '项目').click()
  const data = await getFile(page, '下载项目 JSON')
  expect(Object.keys(JSON.parse(data.toString()).scenes)).toHaveLength(9)
  evidence('tests/fixtures/all-v2.json', data)
})
test('AC11/12 · oversized lines, PNG ZIP continuity, embedded hashes', async ({ page }) => {
  await page.goto('/')
  await button(page, '批量导入').click()
  await page
    .getByLabel('批量脚本')
    .fill('我：' + '文字'.repeat(999) + '\n林小满：' + '🪴'.repeat(1600) + '\n我：结束')
  await button(page, '确认导入').click()
  await button(page, '导出作品').click()
  await page.getByLabel('导出范围').selectOption('long')
  const data = await output(page)
  const zip = unzipSync(data)
  const { pages } = JSON.parse(new TextDecoder().decode(zip['manifest.json']))
  expect(pages.length).toBeGreaterThan(1)
  let last = 0
  for (const p of pages) {
    expect(p.start).toBe(last)
    last = p.end
    const img = PNG.sync.read(Buffer.from(zip[p.file]))
    expect(img.height).toBeLessThanOrEqual(8192)
    expect(createHash('sha256').update(zip[p.file]).digest('hex')).toBe(p.sha256)
  }
  await save(page, data, 'conversation.zip')
})
test('AC14/20 · download and independently decode five videos, cancellation', async ({ page }, info) => {
  test.setTimeout(300000)
  await page.goto('/')
  await button(page, '项目').click()
  const script = JSON.parse((await getFile(page, '下载项目 JSON')).toString())
  script.scenes.wechat.messages.forEach((m: { delayMs: number }, i: number) => {
    m.delayMs = i ? 2075 : 500
  })
  await page
    .locator('#import')
    .setInputFiles({
      name: 'ten.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(script)),
    })
  await button(page, '导入为新项目').click()
  for (const [id, title] of cases.slice(0, 5)) {
    await button(page, title).click()
    await button(page, '导出作品').click()
    await page.getByLabel('导出范围').selectOption('video')
    if (id !== 'wechat') {
      await page.getByLabel('倍率').selectOption('1')
      await page.getByLabel('视频速度').selectOption('2')
    }
    await expect(button(page, '生成作品')).toBeEnabled()
    const codec = await page.getByLabel('视频格式').inputValue()
    const ext = codec === 'avc' ? 'mp4' : 'webm'
    const data = await output(page)
    const dest = info.outputPath(id + '.' + ext)
    writeFileSync(dest, data)
    const meta = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', dest], {
        encoding: 'utf8',
      }),
    )
    const v = meta.streams[0]
    expect([v.width, v.height]).toEqual(id === 'wechat' ? [780, 1688] : [390, 844])
    const seconds = Number(meta.format.duration)
    console.log(id, codec, v.width, v.height, seconds)
    expect(seconds).toBeGreaterThan(1)
    if (id === 'wechat') {
      expect(Math.abs(seconds - 10)).toBeLessThanOrEqual(codec === 'recorder' ? 0.5 : 1 / 30)
      await save(page, data, 'ten-seconds.' + ext)
      const frames = [0, 5, 9.8].map((n) =>
        execFileSync(
          'ffmpeg',
          [
            '-loglevel',
            'error',
            '-ss',
            String(n),
            '-i',
            dest,
            '-frames:v',
            '1',
            '-f',
            'image2pipe',
            '-vcodec',
            'png',
            '-',
          ],
          { maxBuffer: 6e6 },
        ),
      )
      for (const [i, frame] of frames.entries()) {
        expect(PNG.sync.read(frame).width).toBe(780)
        writeFileSync('test-results/frame-' + i + '.png', frame)
      }
      expect(frames[0].equals(frames[1])).toBeFalsy()
      expect(frames[1].equals(frames[2])).toBeFalsy()
    } else execFileSync('ffmpeg', ['-v', 'error', '-i', dest, '-f', 'null', '-'])
    await page.keyboard.press('Escape')
  }
  await button(page, '导出作品').click()
  await page.getByLabel('导出范围').selectOption('video')
  await button(page, '生成作品').click()
  await button(page, '取消生成').click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await button(page, '导出作品').click()
  await expect(button(page, '下载作品')).toHaveCount(0)
})
