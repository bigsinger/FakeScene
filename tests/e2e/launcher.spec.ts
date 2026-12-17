import { test, expect } from '@playwright/test'
import { spawn, execFileSync, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, existsSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

test('一键启动 · 独立运行、端口复用、重启恢复用户', async ({ page }, info) => {
  test.skip(!existsSync('dist/index.html'), '先构建静态包')
  const folder = info.outputPath('独立 发行包')
  mkdirSync(join(folder, 'assets'), { recursive: true })
  mkdirSync(join(folder, 'scripts'))
  for (const file of ['index.html', ...readdirSync('dist/assets').map((asset) => 'assets/' + asset)]) {
    writeFileSync(join(folder, file), readFileSync(join('dist', file)))
  }
  writeFileSync(join(folder, 'scripts/start.mjs'), readFileSync('scripts/start.mjs'))
  const args = ['scripts/start.mjs', '--no-open']
  const options = { cwd: folder, windowsHide: true }
  let processUnderTest: ChildProcess | undefined
  async function start() {
    const child = spawn(process.execPath, args, options)
    processUnderTest = child
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    await expect.poll(() => output).toContain('FakeScene  http://')
    return 'http://127.0.0.1:' + readFileSync(join(folder, '.fakescene-port.local'), 'utf8').trim() + '/'
  }
  async function stop() {
    if (processUnderTest && processUnderTest.exitCode === null && processUnderTest.signalCode === null) {
      const exit = once(processUnderTest, 'exit')
      processUnderTest.kill()
      await exit
    }
  }
  try {
    const url = await start()
    await page.goto(url)
    await expect(page.getByText('已保存到本地')).toBeVisible()
    await page.getByRole('button', { name: '预置用户', exact: true }).click()
    await page.getByRole('button', { name: '添加用户' }).click()
    await page.getByLabel('名称', { exact: true }).fill('保留用户')
    await page.getByRole('button', { name: '保存用户' }).click()
    await expect(page.getByRole('button', { name: '查看保留用户' })).toBeVisible()
    expect(execFileSync(process.execPath, args, { ...options, timeout: 5000, encoding: 'utf8' })).toContain(
      '复用现有服务',
    )
    expect((await page.request.get(url + 'scripts/start.mjs')).status()).toBe(404)
    await stop()
    expect(await start()).toEqual(url)
    await page.reload()
    await page.getByRole('button', { name: '选择预置用户' }).click()
    await expect(page.getByRole('button', { name: '选择保留用户' })).toBeVisible()
  } finally {
    await stop()
  }
})
