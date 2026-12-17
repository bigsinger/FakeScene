import { graphemes } from './drawing'
import type { Chat } from '../domain/model'
import type { Layout } from './layout'
export function timeline(s: Chat) {
  let time = 0
  const points = s.messages.map((m, i) => {
    const delay =
      m.kind === 'image'
        ? 1600
        : m.kind === 'text' || m.kind === 'system'
          ? Math.max(1000, Math.min(3500, 800 + 45 * Array.from(graphemes.segment(m.payload.text)).length))
          : 1200
    time += m.delayMs ?? (i ? delay : 500)
    return time
  })
  return { points, duration: time + 1200 }
}
export function frameAt(ms: number, list: Layout, schedule: ReturnType<typeof timeline>) {
  const { points } = schedule
  let visible = 0
  while (visible < points.length && points[visible] <= ms) visible++
  const from = list.scroll(visible - 1),
    to = list.scroll(visible)
  const f = visible ? Math.min(1, (ms - points[visible - 1]) / 220) : 0
  return { visible, scroll: Math.round(from + (to - from) * (1 - (1 - f) ** 3)) }
}
