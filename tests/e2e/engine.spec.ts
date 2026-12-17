import { test, expect } from './base'
import sample from '../fixtures/v1.json' with { type: 'json' }
test('M1 · WeChat V1 → script → offline 2× PNG → V2 → identical PNG', async ({ page, context }) => {
  await page.goto('/tests/fixtures/engine.html')
  await page.waitForFunction(() => !!window.engine)
  await page.evaluate(() => window.engine.library.setup())
  await context.setOffline(true)
  const result = await page.evaluate(async (sample) => {
    const { library, backup, readBackup, drawPNG, layout, parseScript, digest } = window.engine

    const p = await readBackup(new Blob([JSON.stringify(sample)]), () => {})
    const s = p.scenes.wechat!
    if (s.type !== 'chat') throw Error()
    s.messages.push(...parseScript('我：周六见', s, true).messages)
    const render = async (v: typeof p) =>
      drawPNG(layout('wechat', v.scenes.wechat!, library), 2, { visible: 4, scroll: 0 })
    const file = await render(p)
    const image = await createImageBitmap(file)
    const copy = await readBackup(await backup(p), () => {})
    return [
      s.messages.length,
      image.width,
      image.height,
      (await digest(file)) === (await digest(await render(copy))),
    ]
  }, sample)
  expect(result).toEqual([4, 780, 1688, true])
})
