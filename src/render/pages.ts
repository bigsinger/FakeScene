import type { Layout, Page } from './layout'
export function fits(width: number, height: number) {
  return width <= 8192 && height <= 8192 && width * height <= 24_000_000
}
/** Cut coordinates are half-open intervals in unscaled content coordinates. */
export function pages({ flow, t }: Layout, scale: number, edge = 8192) {
  const limit = Math.floor(Math.min(edge, 24_000_000 / (t.w * scale)) / scale)
  const result: Page[] = []
  let start = 0
  do {
    const first = !result.length,
      head = first ? t.top : 0
    const last = flow.height - start + head + t.bottom <= limit
    let end = flow.height,
      continued = false
    if (!last) {
      const cap = start + limit - head - 22
      const block = flow.blocks.find((b) => b.end > cap) ?? flow.blocks.at(-1)!
      if (block.start > start) end = block.start
      else {
        const cut = block.lines.findLast((y) => y > start && y <= cap)
        if (!cut) throw Error('单项超过画布容量，请减小倍率或缩小素材')
        end = cut
        continued = true
      }
    }
    result.push({ start, end, first, last, continued, height: head + end - start + (last ? t.bottom : 22) })
    start = end
  } while (start < flow.height)
  return result
}
export function probe(w: number, h: number) {
  if (!fits(w, h)) return false
  const canvas = document.createElement('canvas')
  try {
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.fillRect(w - 1, h - 1, 1, 1)
    return ctx.getImageData(w - 1, h - 1, 1, 1).data[3] === 255
  } catch {
    return false
  } finally {
    canvas.width = 0
  }
}
