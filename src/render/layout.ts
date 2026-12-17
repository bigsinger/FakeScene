import { self, summary, who, type Chat, type Message, type Id, type Scene } from '../domain/model'
import { hm, timeLabel } from '../domain/script'
import type { Library } from '../storage/assets'
import {
  context,
  font,
  measure,
  wrap,
  label,
  rect,
  picture,
  icon,
  paths,
  header,
  footer,
  type Ctx,
  type Theme,
} from './drawing'
import { content } from './other'

export interface Block {
  id: string
  start: number
  end: number
  lines: number[]
  draw: (ctx: Ctx, y: number, visible: number) => void
}
export class Flow {
  blocks: Block[] = []
  height = 0
  add(id: string, h: number, draw: Block['draw'], lines: number[] = []) {
    const start = this.height
    this.height += Math.ceil(h)
    this.blocks.push({ id, start, end: this.height, lines: lines.map((n) => n + start), draw })
  }
}
function chat(flow: Flow, t: Theme, s: Chat) {
  const { id, w, d, offset, lib, fg, sub, surface } = t
  const we = id === 'wechat',
    ai = id === 'chatgpt',
    apple = id === 'imessage',
    wa = id === 'whatsapp',
    inline = wa || id === 'telegram'
  const me = self(s)
  const byId = new Map(s.messages.map((m) => [m.id, m]))
  let lastSelf = -1
  const latest = s.messages.map((m, i) => {
    if (m.authorId === me.id) lastSelf = i
    return lastSelf
  })
  for (const [index, m] of s.messages.entries()) {
    const first = !index,
      author = who(s, m),
      mine = author === me,
      prev = s.messages[index - 1]
    const stamp = we ? timeLabel(m, prev) : first && !ai ? (apple ? '今天 ' : '') + hm(m) : ''
    const nick = we && !mine && s.people.length > 2
    const gap = (first ? 16 : 0) + (stamp ? 35 : 0)
    const drawStamp = (c: Ctx, y: number) => {
      if (!stamp) return
      if (inline) rect(c, w / 2 - 32, y + gap - 35, 64, 24, '#0002', 12)
      label(c, stamp, w / 2, y + gap - 24, 13, sub, 400, 'center')
    }
    if (m.kind === 'system' || m.kind === 'recall') {
      const lines = wrap(
        m.kind === 'recall' ? (mine ? '你' : '“' + author?.name + '”') + summary(m) : summary(m),
        w - 48,
        font(14),
      )
      flow.add(
        m.id,
        gap + lines.length * 22 + 17,
        (c, y) => {
          drawStamp(c, y)
          lines.forEach((line, i) =>
            label(c, line, w / 2, y + gap + 11 + i * 22, 14, sub, 400, 'center', w - 48),
          )
        },
        lines.slice(1).map((_, i) => gap + 22 * (i + 1)),
      )
      continue
    }
    const bare = ai && !mine,
      photo = m.kind === 'image'
    const max = we ? w - 124 : bare ? w - 34 : w - 82,
      sz = (ai ? 16 : we ? 17.5 : 17) + offset,
      dy = (ai ? 26 : 24) + offset
    const lines = messageLines(m, max - (bare ? 0 : 26), sz, bare)
    const width = Math.max(0, ...lines.map((l) => measure(l.text, l.style))) + (bare ? 0 : 27)
    const orig = m.quotedId ? byId.get(m.quotedId) : undefined
    const quote = m.quote ? '原消息已删除' : orig ? (who(s, orig)?.name ?? '系统') + '：' + summary(orig) : ''
    const qh = quote ? 36 : 0
    const im = photo && lib.items.get(m.payload.assetId)?.image
    const iw = im ? Math.min(254, max, (300 * im.width) / im.height) : Math.min(254, max)
    const bw = photo
      ? inline
        ? Math.max(80, iw)
        : iw
      : bare
        ? max
        : m.kind === 'voice'
          ? 92 + 2 * m.payload.seconds
          : Math.min(max, Math.max(inline ? 90 : 43, width))
    const bh = photo
      ? Math.max(1, Math.round(im ? (bw * im.height) / im.width : 130))
      : lines.length * dy + (bare ? 0 : 20)
    const h = bh + (inline ? 17 : 0),
      top = gap + (nick ? 20 : 0),
      x = mine ? w - bw - (we ? 68 : 16) : we ? 68 : 17
    const color = we
      ? mine
        ? d
          ? '#41a95b'
          : '#95ec69'
        : surface
      : apple
        ? mine
          ? '#1689fa'
          : d
            ? '#343438'
            : '#e9e9ee'
        : inline
          ? mine
            ? d
              ? '#075b50'
              : wa
                ? '#d9fdd3'
                : '#e0ffca'
            : surface
          : d
            ? '#313235'
            : '#f1f1f1'
    const textColor = apple && mine ? 'white' : we && mine ? '#101610' : fg
    const cut = lines.slice(1).map((_, i) => top + (bare ? 0 : 10) + (i + 1) * dy)
    flow.add(
      m.id,
      top + Math.max(h, we ? 42 : 0) + qh + (we ? 27 : ai ? 16 : 14) + (apple && mine ? 18 : 0),
      (c, start, visible) => {
        drawStamp(c, start)
        const y = start + top
        if (we && author) {
          picture(c, lib, author.avatarAssetId, mine ? w - 55 : 13, start + gap, 42, 42, 6, author.name)
          if (nick) label(c, author.name, x, y - 12, 13, sub, 400, 'left', max)
        }
        if (!bare) {
          if (!photo && we)
            icon(
              c,
              mine ? 'M0 2L12 12L0 22Z' : 'M24 2L12 12L24 22Z',
              mine ? x + bw + 7 : x - 7,
              y + 20,
              color,
              17,
              true,
            )
          if (!photo || inline) rect(c, x, y, bw, h, color, we ? 6 : apple ? 22 : inline ? 11 : 18)
        }
        if (photo) picture(c, lib, m.payload.assetId, x + (bw - iw) / 2, y, iw, bh, 7)
        const pad = bare ? 0 : 13
        const startLine = Math.max(0, Math.floor((-y - 20) / dy))
        for (let i = startLine; i < lines.length; i++) {
          const l = lines[i],
            ly = y + (bare ? 0 : 10) + i * dy
          if (ly > c.canvas.height) break
          if (l.code) rect(c, x, ly, bw, dy, d ? '#2b2b31' : '#eff1f4')
          label(
            c,
            l.text,
            x + pad + (l.code ? 7 : 0),
            ly + dy / 2,
            sz,
            textColor,
            400,
            'left',
            bw - 2 * pad - (l.code ? 14 : 0),
            l.code,
          )
        }
        if (inline) {
          label(
            c,
            hm(m) + (mine ? '  ' + (m.receipt === 'sent' ? '✓' : '✓✓') : ''),
            x + bw - 9,
            y + h - 11,
            11,
            mine && m.receipt !== 'delivered' ? '#299bc6' : sub,
            400,
            'right',
            bw - 12,
          )
        }
        if (apple && mine && latest[visible - 1] === index)
          label(c, m.receipt === 'read' ? '已读' : '已送达', w - 18, y + h + 12, 12, sub, 550, 'right')
        if (quote) {
          const qx = mine ? w - 68 - max : x
          rect(c, qx, y + h + 6, max, 29, d ? '#303132' : '#ddd', 5)
          label(
            c,
            quote.replace(/\s+/g, ' ').slice(0, 80),
            qx + 8,
            y + h + 20,
            13,
            sub,
            400,
            'left',
            max - 16,
          )
        }
      },
      cut,
    )
  }
}
function messageLines(m: Message, max: number, sz: number, markdown: boolean) {
  if (m.kind === 'image') return []
  const text = m.kind === 'voice' ? '  )))    ' + m.payload.seconds + '″' : summary(m)
  let code = false
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .flatMap((para) => {
      if (markdown && para.startsWith('```')) {
        code = !code
        return []
      }
      const style = font(sz, 400, code)
      const value = markdown && !code ? para.replace(/^[-*] /, '• ') : para
      return wrap(value, max - (code ? 14 : 0), style).map((text) => ({ text, style, code }))
    })
}
export function layout(id: Id, s: Scene, lib: Library) {
  const t = context(id, s, lib),
    flow = new Flow()
  if (s.type === 'chat') chat(flow, t, s)
  else content(flow, t, s)
  const viewport = t.h - t.top - t.bottom
  const scroll = (visible = flow.blocks.length) =>
    Math.max(0, (flow.blocks[visible - 1]?.end ?? 0) - viewport)
  return { t, flow, viewport, scroll }
}
export type Layout = ReturnType<typeof layout>
export type Frame = { visible: number; scroll: number }
export type Page = {
  start: number
  end: number
  first: boolean
  last: boolean
  height: number
  continued: boolean
}
export function draw(canvas: HTMLCanvasElement, list: Layout, scale: number, frame: Frame, page?: Page) {
  const { t, flow } = list,
    { s, w, top, bg, lib, id, d } = t
  const height = page?.height ?? t.h
  if (canvas.width !== w * scale) canvas.width = w * scale
  if (canvas.height !== height * scale) canvas.height = height * scale
  const c = canvas.getContext('2d')
  if (!c) throw Error('画布分配失败，请减小倍率')
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.imageSmoothingQuality = 'high'
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const y = page && !page.first ? 0 : top,
    start = page?.start ?? frame.scroll,
    end = page?.end ?? start + list.viewport
  rect(c, 0, 0, w, height, bg)
  if (y) header(c, t)
  c.save()
  c.beginPath()
  c.rect(0, y, w, end - start)
  c.clip()
  if (s.background) picture(c, lib, s.background, 0, y, w, end - start, 0)
  else if (id === 'whatsapp' || id === 'telegram') {
    rect(c, 0, y, w, end - start, d ? '#10222a' : id === 'whatsapp' ? '#efe8db' : '#d6e9d7')
    for (let j = 0; j < (end - start) / 38; j++)
      for (let i = 0; i < 10; i++)
        icon(
          c,
          (j + i) % 2 ? paths.heart : paths.smile,
          i * 43 + (j % 2) * 22,
          y + 19 + j * 38,
          d ? '#ffffff0c' : '#79664212',
          17,
        )
  }
  for (let i = 0; i < frame.visible && i < flow.blocks.length; i++) {
    const b = flow.blocks[i]
    if (b.start >= end) break
    if (b.end > start) b.draw(c, y + b.start - start, frame.visible)
  }
  c.restore()
  return footer(c, t, height, page?.last ?? true, page?.continued ?? false)
}
