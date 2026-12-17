import { chromium } from '@playwright/test'
import { preview } from 'vite'
import os from 'node:os'
import { readFileSync, writeFileSync } from 'node:fs'

const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  const url = server.resolvedUrls.local[0]
  await page.goto(url)
  await page.getByText('已保存到本地').waitFor()
  const env = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable',
      fonts: ['Microsoft YaHei', 'Segoe UI'].filter((name) => document.fonts.check('16px "' + name + '"')),
    }
  })
  const result = {
    os: os.platform() + ' ' + os.release(),
    logicalCpus: os.cpus().length,
    ramGiB: Math.round(os.totalmem() / 2 ** 30),
    browser: browser.version(),
    ...env,
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const project = JSON.parse(readFileSync('tests/fixtures/prototype.json', 'utf8'))
  const messages = project.scenes.wechat.messages
  project.scenes = { wechat: project.scenes.wechat }
  project.scenes.wechat.messages = Array.from({ length: 100 }, (_, i) => ({
    ...messages[i % 10 === 0 ? 2 : 1],
    id: 'm' + i,
    time: '10:30',
  }))
  await button('项目').click()
  await page
    .locator('#import')
    .setInputFiles({
      name: 'bench.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(project)),
    })
  await button('导入为新项目').click()
  await page.locator('#row-99').waitFor()
  const edit = await page.evaluate(async () => {
    const wait = () => new Promise((r) => requestAnimationFrame(r))
    const click = (label) =>
      Array.from(document.querySelectorAll('dialog button'))
        .find((b) => b.textContent.trim() === label)
        .click()
    const fill = (el, value) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const edit = [],
      bulk = []
    for (let i = 0; i < 33; i++) {
      document.querySelector('#row-99 .item').click()
      await wait()
      fill(document.querySelector('dialog textarea'), '新版消息 ' + i)
      await wait()
      const start = performance.now()
      click('保存修改')
      await wait()
      if (!document.querySelector('#row-99').textContent.includes('新版消息 ' + i)) throw Error('edit')
      edit.push(performance.now() - start)
    }
    for (let i = 0; i < 33; i++) {
      document.querySelector('.list-head button').click()
      await wait()
      const el = document.querySelector('dialog select')
      el.value = 'replace'
      el.dispatchEvent(new Event('change', { bubbles: true }))
      await wait()
      const text = Array.from({ length: 500 }, (_, n) => '我：' + i + ' / ' + n).join('\n')
      const start = performance.now()
      fill(document.querySelector('dialog textarea'), text)
      await Promise.resolve()
      click('确认导入')
      await wait()
      if (!document.querySelector('#row-499')?.textContent.includes(i + ' / 499')) throw Error('import')
      bulk.push(performance.now() - start)
    }
    return { edit, bulk }
  })
  await button('WhatsApp').click()
  await button('导出作品').click()
  const stress = await page.evaluate(async () => {
    const next = () => new Promise((r) => requestAnimationFrame(r))
    const click = (label) =>
      Array.from(document.querySelectorAll('dialog button'))
        .find((b) => b.textContent.trim() === label)
        .click()
    const png = [],
      heap = []
    for (let i = 0; i < 33; i++) {
      const select = document.querySelector('dialog select')
      select.value = 'screen'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      await next()
      const start = performance.now()
      click('生成作品')
      while (!document.querySelector('dialog')?.textContent.includes('下载作品')) {
        if (performance.now() - start > 10000 || document.querySelector('dialog [role=alert]'))
          throw Error('PNG')
        await next()
      }
      png.push(performance.now() - start)
      if (i % 5 === 2) heap.push(performance.memory?.usedJSHeapSize)
    }
    return { png, heap }
  })
  for (const [name, values] of Object.entries({ ...edit, png: stress.png })) {
    const samples = values
      .slice(3)
      .sort((a, b) => a - b)
      .map((v) => Math.round(v * 10) / 10)
    result[name] = { p50: samples[14], p95: samples[28], samples }
  }
  result.pngHeapBytes = stress.heap
  await page.keyboard.press('Escape')
  for (let i = 0; i < 5; i++) {
    await button('导出作品').click()
    await page.getByLabel('导出范围').selectOption('video')
    await button('生成作品').click()
    await button('取消生成').click()
  }
  result.cancelled = 5
  writeFileSync('docs/benchmark.json', JSON.stringify(result, null, 2) + '\n')
  console.log(result)
} finally {
  await browser.close()
  await server.close()
}
