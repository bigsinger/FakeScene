import { app, templates, type Id, type Scene } from '../domain/model'
import type { Library } from '../storage/assets'
export const fontFamily = '"Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif'
export const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' })
const widths = new Map<string, number>()
let measureContext: CanvasRenderingContext2D
export function font(size: number, weight = 400, mono = false) {
  return weight + ' ' + size + 'px ' + (mono ? 'Consolas,monospace' : fontFamily)
}
export function measure(text: string, style: string) {
  const key = style + '|' + text
  if (widths.has(key)) return widths.get(key)!
  measureContext ??= document.createElement('canvas').getContext('2d')!
  measureContext.font = style
  const n = measureContext.measureText(text).width
  if (widths.size > 20000) widths.clear()
  widths.set(key, n)
  return n
}
export function wrap(text: string, max: number, style: string) {
  const lines: string[] = []
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line: string[] = [],
      w = 0
    for (const { segment: g } of graphemes.segment(para)) {
      const gw = measure(g, style)
      if (line.length && w + gw > max) {
        const tail: string[] = []
        if (line.length > 1 && (/[，。！？、：；”）》】,.!?]/.test(g) || /[（“《【(]/.test(line.at(-1)!)))
          tail.unshift(line.pop()!)
        lines.push(line.join(''))
        line = tail
        w = measure(line.join(''), style)
      }
      w += gw
      line.push(g)
    }
    lines.push(line.join(''))
  }
  return lines
}
export type Ctx = CanvasRenderingContext2D
export function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string, r = 0, stroke = 0) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  if (stroke) {
    c.lineWidth = stroke
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
export function label(
  c: Ctx,
  t: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 400,
  align: CanvasTextAlign = 'left',
  max = 1000,
  mono = false,
) {
  c.font = font(size, weight, mono)
  c.textBaseline = 'middle'
  c.textAlign = align
  c.fillStyle = color
  c.fillText(t, x, y, max)
}
export function icon(c: Ctx, path: string, x: number, y: number, color: string, size = 24, fill = false) {
  c.save()
  c.translate(x - size / 2, y - size / 2)
  c.scale(size / 24, size / 24)
  c.lineWidth = 1.9
  c.strokeStyle = color
  c.fillStyle = color
  const p = new Path2D(path)
  if (fill) c.fill(p)
  else c.stroke(p)
  c.restore()
}
export const paths = {
  back: 'M16 3L7 12L16 21',
  arrow: 'M20 12H4M12 4L4 12L12 20',
  plus: 'M12 4V20M4 12H20',
  heart: 'M12 21C-7 9 5 -2 12 6C19 -2 31 9 12 21Z',
  smile: 'M12 1a11 11 0 1 0 .01 0 M8 10v.1M16 10v.1M7 14Q12 21 17 14',
  audio: 'M12 1a11 11 0 1 0 .01 0 M8 9Q11 12 8 15M11 7Q16 12 11 17M14 5Q21 12 14 19',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4',
  phone: 'M6 3L3 6Q4 18 18 21L21 18L16 14L13 16Q9 14 8 10L10 8Z',
  video: 'M3 6H15V18H3ZM15 10L21 6V18L15 14',
  paper: 'M21 11l-9 9a6 6 0 0 1-9-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l9-9',
  more: 'M5 12h.3 M12 12h.3 M19 12h.3',
}
export function picture(
  c: Ctx,
  lib: Library,
  id: string | null,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 6,
  initial = '',
) {
  const image = id && lib.items.get(id)?.image
  if (!image) {
    rect(c, x, y, w, h, '#c9d7ed', r)
    label(
      c,
      initial.slice(0, 1) || '图片缺失',
      x + w / 2,
      y + h / 2,
      Math.min(20, w / 3),
      '#425a8b',
      600,
      'center',
      w - 4,
    )
    return
  }
  const scale = Math.max(w / image.width, h / image.height)
  const sw = w / scale,
    sh = h / scale
  c.save()
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.clip()
  c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h)
  c.restore()
}
export function context(id: Id, s: Scene, lib: Library) {
  const { dark: d } = s,
    android = s.device === 'android',
    call = id === 'call',
    we = id === 'wechat'
  const w = android ? 412 : 390,
    h = android ? 892 : 844
  const fg = call ? '#fff' : d ? '#f0f0f1' : '#141518',
    sub = call ? '#ced4e1' : d ? '#aaaeb6' : '#777e8a'
  const surface = d ? '#1d1e20' : '#fff',
    bg = we ? (d ? '#111' : '#ededed') : call ? (d ? '#151b28' : '#334859') : surface
  const top = (s.status ? (android ? 39 : 49) : 0) + (call ? 0 : id === 'imessage' ? 75 : 50)
  const bottom = 16 + 22 + (s.input && (s.type === 'chat' || s.type === 'mail') ? 59 : 0)
  return {
    id,
    s,
    lib,
    d,
    android,
    w,
    h,
    fg,
    sub,
    surface,
    bg,
    top,
    bottom,
    accent: d ? '#80baff' : '#1479db',
    offset: s.font === 'large' ? 3 : s.font === 'small' ? -2 : 0,
  }
}
export type Theme = ReturnType<typeof context>
export function header(c: Ctx, t: Theme) {
  const { id, s, lib, top, w, android, fg, sub, accent, bg } = t
  rect(c, 0, 0, w, top, bg)
  if (s.status) {
    const y = android ? 20 : 26
    label(c, s.time, android ? 23 : 57, y, 16, fg, 650, android ? 'left' : 'center')
    if (android) rect(c, w / 2 - 6, 13, 12, 12, '#07080a', 6)
    else {
      rect(c, w / 2 - 57, 10, 114, 32, '#09090b', 16)
      rect(c, w / 2 + 36, 22, 8, 8, '#171e2d', 4)
    }
    for (let i = 0; i < 4; i++) rect(c, w - 103 + 4.9 * i, y + 5 - i * 3, 3.5, 3 + i * 3, fg, 1)
    icon(c, 'M1 8Q12 -1 23 8M5 12Q12 6 19 12M9 16Q12 14 15 16M12 19h.1', w - 69, y + 1, fg, 22)
    rect(c, w - 53, y - 6, 25, 13, fg, 3, 1)
    rect(c, w - 51, y - 4, 19, 9, fg, 2)
    rect(c, w - 27, y - 2, 2, 5, fg, 1)
  }
  if (s.type === 'call') return
  const y = top - 25
  const back = (color = fg) => icon(c, android ? paths.arrow : paths.back, 22, y, color)
  const more = () => {
    for (let i = -1; i <= 1; i++)
      rect(c, w - 30 + (android ? 0 : i * 7), y - 2 + (android ? i * 7 : 0), 4, 4, fg, 2)
  }
  if (id === 'chatgpt') {
    icon(c, 'M3 7H21M3 16H15', 24, y, fg)
    label(c, s.title, 49, y, 19, fg, 650, 'left', w - 135)
    icon(c, 'M5 19L6 14L17 3L21 7L10 18ZM13 4H3V21H20V12', w - 66, y, fg, 21)
    more()
  } else if (id === 'imessage' && s.type === 'chat') {
    back(accent)
    picture(c, lib, s.people.find((p) => !p.isSelf)!.avatarAssetId, w / 2 - 21, top - 71, 42, 42, 21, s.title)
    label(c, s.title, w / 2, top - 15, 14, fg, 550, 'center', 205)
    icon(c, paths.video, w - 30, y - 10, accent)
  } else if ((id === 'telegram' || id === 'whatsapp') && s.type === 'chat') {
    back(accent)
    picture(c, lib, s.people.find((p) => !p.isSelf)!.avatarAssetId, 38, y - 20, 40, 40, 20, s.title)
    label(c, s.title, 87, y - 10, 16, fg, 620, 'left', w - 201)
    label(c, id === 'telegram' ? '在线' : 'online', 87, y + 10, 12, id === 'telegram' ? accent : sub)
    icon(c, paths.phone, w - (android ? 67 : 25), y, accent, 22)
    if (android) more()
    else icon(c, paths.video, w - 66, y, accent)
  } else {
    back(id === 'mail' ? accent : fg)
    const title =
      s.type === 'chat'
        ? s.title + (s.people.length > 2 ? ' (' + s.people.length + ')' : '')
        : id === 'instagram'
          ? '帖子'
          : id === 'mail'
            ? '收件箱'
            : templates[id].label
    label(c, title, android ? 52 : w / 2, y, 18, fg, 600, android ? 'left' : 'center', w - 110)
    more()
  }
  rect(c, 0, top - 1, w, 1, '#88888830')
}

export function footer(c: Ctx, t: Theme, height: number, last: boolean, continued: boolean) {
  const { id, w, bottom, d, fg, sub, bg, android, surface } = t
  const y = height - bottom,
    m = y + 29,
    we = id === 'wechat'
  const color = we ? (d ? '#202124' : '#f7f7f7') : bg
  if (last) {
    rect(c, 0, y, w, bottom, color)
    if (bottom > 38) {
      rect(c, 0, y, w, 1, '#88888830')
      if (we) {
        icon(c, paths.audio, 26, m, fg, 28)
        rect(c, 50, y + 9, w - 142, 40, surface, 6)
        icon(c, paths.smile, w - 66, m, fg, 28)
        rect(c, w - 39, m - 13, 26, 26, fg, 13, 1.7)
        icon(c, paths.plus, w - 26, m, fg, 19)
      } else if (id === 'mail') {
        rect(c, 16, y + 8, w - 32, 42, sub, 19, 1)
        icon(c, 'M11 5L3 12L11 19V14Q18 14 21 19Q21 9 11 9Z', 40, m, sub, 20)
        label(c, '回复', 62, m, 16, sub)
      } else {
        icon(c, id === 'telegram' ? paths.paper : paths.plus, 25, m, fg)
        rect(c, 48, y + 8, w - 64, 42, d ? '#313338' : '#f1f2f4', 21)
        label(c, id === 'imessage' ? 'iMessage' : id === 'chatgpt' ? '询问任何问题' : '消息', 65, m, 16, sub)
        icon(c, paths.mic, w - 40, m, fg, 20)
      }
    }
    if (android) {
      icon(c, 'M16 5L7 12L16 19Z', w * 0.25, height - 8, fg, 15)
      rect(c, w / 2 - 5, height - 13, 10, 10, fg, 5, 1.2)
      rect(c, w * 0.75 - 5, height - 13, 10, 10, fg, 2, 1.2)
    } else rect(c, w / 2 - 62, height - 10, 124, 4.5, fg, 3)
  }
  const markY = height - (last ? 38 : 22)
  rect(c, 0, markY, w, 22, color)
  label(c, '模拟内容 · ' + app.name, w / 2, markY + 11, 11.5, sub, 500, 'center')
  if (continued) label(c, '续下页', w - 18, markY + 11, 11, sub, 400, 'right')
  return markY
}
