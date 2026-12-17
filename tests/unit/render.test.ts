import { it, expect } from 'vitest'
import { pages, fits } from '../../src/render/pages'
import { timeline, frameAt } from '../../src/render/timeline'
import type { Chat } from '../../src/domain/model'
import type { Layout } from '../../src/render/layout'
import { Flow } from '../../src/render/layout'
function pageList(h: number) {
  const flow = new Flow()
  for (let y = 0; y < h; y += 50) flow.add('p' + y, Math.min(50, h - y), () => {})
  return { flow, t: { top: 99, bottom: 97, w: 390 } } as Layout
}
it('AC11 · 8192 is inclusive, no gaps for a half logical pixel overflow', () => {
  expect(fits(780, 8192)).toBe(true)
  expect(fits(780, 8193)).toBe(false)
  expect(fits(5000, 5000)).toBe(false)
  expect(pages(pageList(3900), 2)).toHaveLength(1)
  const cuts = pages(pageList(3901), 2)
  expect(cuts).toHaveLength(2)
  expect(cuts[0].end).toEqual(cuts[1].start)
  expect(cuts[1].end).toBe(3901)
})
it('AC12 · preserves whole images and splits only at line boundaries', () => {
  const list = pageList(0)
  list.flow.add('text', 3700, () => {})
  list.flow.add('photo', 300, () => {})
  list.flow.add(
    'block',
    8900,
    () => {},
    Array.from({ length: 88 }, (_, i) => 100 * (i + 1)),
  )
  const cuts = pages(list, 2)
  expect(cuts[0].end).toBe(3700)
  expect(cuts.at(-1)?.end).toBe(12900)
  for (const [i, page] of cuts.entries()) {
    expect(page.start).toBe(i ? cuts[i - 1].end : 0)
    expect(page.height * 2).toBeLessThanOrEqual(8192)
    expect(page.end % 100).toBe(0)
  }
})
it('AC13 · controls first appearance, scroll and final hold', () => {
  const list = { scroll: (n: number) => Math.max(n * 100, 0) } as Layout
  const s = {
    messages: [
      { kind: 'text', payload: { text: '1' } },
      { kind: 'image' },
      { kind: 'text', payload: { text: '👨‍👩‍👧‍👦'.repeat(10) } },
    ],
  } as Chat
  const schedule = timeline(s)
  expect(schedule).toEqual({ points: [500, 2100, 3350], duration: 4550 })
  expect(frameAt(499, list, schedule)).toEqual({ visible: 0, scroll: 0 })
  expect(frameAt(500, list, schedule).visible).toBe(1)
  expect(frameAt(2320, list, schedule)).toEqual({ visible: 2, scroll: 200 })
  expect(frameAt(4550, list, schedule)).toEqual({ visible: 3, scroll: 300 })
})
