import { phases, type Scene, type Chat } from '../domain/model'
import type { Flow } from './layout'
import { font, icon, label, paths, picture, rect, wrap, type Theme } from './drawing'
export function content(flow: Flow, t: Theme, s: Exclude<Scene, Chat>) {
  const { id, w, h, top, bottom, d, fg, sub, lib, offset } = t
  const blue = d ? '#98b6e6' : '#50658a'
  if (s.type === 'call') {
    flow.add('call', h - top - bottom, (c, y) => {
      if (!s.background) {
        const gradient = c.createLinearGradient(0, 0, w, h)
        gradient.addColorStop(0, t.bg)
        gradient.addColorStop(0.48, d ? '#252839' : '#58717c')
        gradient.addColorStop(1, d ? '#070912' : '#1e2739')
        c.fillStyle = gradient
        c.fillRect(0, y, w, h)
      }
      const mid = w / 2
      picture(c, lib, s.avatar, mid - 57, y + 93, 114, 114, 57, s.title)
      label(c, s.title, mid, y + 251, 32 + offset, fg, 500, 'center', w - 46)
      const seconds = s.duration
      const duration = [
        ...(seconds >= 3600 ? [Math.floor(seconds / 3600)] : []),
        Math.floor(seconds / 60) % 60,
        seconds % 60,
      ]
        .map((v) => String(v).padStart(2, '0'))
        .join(':')
      const info = phases[s.phase] + (['active', 'ended'].includes(s.phase) ? '  ' + duration : '')
      label(c, info, mid, y + 296, 18, fg, 400, 'center')
      if (s.phase === 'ended') return
      const incoming = s.phase === 'incoming'
      if (s.phase === 'active') {
        for (const [i, text] of ['静音', '键盘', '免提', '添加', '视频', '通讯录'].entries()) {
          const x = 90 + (i % 3) * 105,
            uy = y + 380 + Math.floor(i / 3) * 96
          rect(c, x - 29, uy - 29, 58, 58, '#ffffff2b', 29)
          icon(c, [paths.mic, paths.more, paths.audio, paths.plus, paths.video, paths.smile][i], x, uy, fg)
          label(c, text, x, uy + 44, 13, fg, 400, 'center')
        }
      }
      for (const pick of incoming ? [false, true] : [false]) {
        const x = mid + (incoming ? (pick ? 103 : -103) : 0),
          cy = y + 590
        rect(c, x - 36, cy - 36, 72, 72, pick ? '#30c960' : '#f04345', 36)
        c.save()
        c.translate(x, cy)
        if (!pick) c.rotate(2.35)
        icon(c, paths.phone, 0, 0, '#fff', 39, true)
        c.restore()
        label(c, pick ? '接听' : incoming ? '拒绝' : '挂断', x, cy + 59, 15, fg, 400, 'center')
      }
    })
    return
  }
  function paragraph(
    key: string,
    text: string,
    x: number,
    width: number,
    size: number,
    color = fg,
    bold = 400,
    pad = 6,
    fill = '',
  ) {
    const sz = size + offset,
      dy = sz + 9
    const lines = wrap(text, width, font(sz, bold))
    flow.add(
      key,
      lines.length * dy + 2 * pad,
      (c, y) => {
        if (fill) rect(c, x - 10, y, width + 20, lines.length * dy + 2 * pad, fill, 4)
        const start = Math.max(0, Math.floor((-y - pad) / dy))
        for (let i = start; i < lines.length && y + i * dy < c.canvas.height; i++)
          label(c, lines[i], x, y + pad + (i + 0.5) * dy, sz, color, bold, 'left', width)
      },
      lines.slice(1).map((_, i) => pad + (i + 1) * dy),
    )
  }
  if (s.type === 'mail') {
    paragraph('subject', s.subject, 21, w - 42, 23, fg, 650, 22)
    flow.add('sender', 32, (c, y) => {
      picture(c, lib, s.avatar, 20, y, 44, 44, 22, s.title)
      label(c, s.title, 76, y + 13, 16, fg, 650, 'left', w - 160)
      label(c, s.time, w - 20, y + 14, 14, sub, 400, 'right')
    })
    paragraph('address', s.address, 76, w - 96, 13, sub, 400, 1)
    paragraph('to', '收件人  ' + s.to, 76, w - 96, 13, sub)
    flow.add('rule', 20, (c, y) => rect(c, 20, y + 8, w - 40, 1, '#88888844'))
    s.body.split('\n').forEach((p, i) => paragraph('p' + i, p, 21, w - 42, 17, fg, 400, 0))
    flow.add('end', 24, () => {})
    return
  }
  const moments = id === 'moments'
  if (moments) {
    flow.add('profile', 58, (c, y) => {
      picture(c, lib, s.avatar, 16, y + 22, 46, 46, 6, s.title)
      label(c, s.title, 76, y + 35, 17, blue, 620, 'left', w - 94)
    })
    paragraph('body', s.body, 76, w - 94, 17, fg, 400, 0)
    const n = s.photos.length,
      cols = n === 4 ? 2 : Math.min(3, n),
      gap = 5
    const side = n === 1 ? w - 111 : Math.floor((w - 96 - gap * 2) / 3)
    for (let i = 0; i < n; i += cols) {
      const height = n === 1 ? Math.round((side * 2) / 3) : side
      flow.add('grid' + i, height + gap, (c, y) => {
        s.photos
          .slice(i, i + cols)
          .forEach((photo, j) => picture(c, lib, photo, 76 + j * (side + gap), y + gap, side, height, 2))
      })
    }
    if (s.location) paragraph('location', s.location, 76, w - 96, 14, blue, 400, 9)
    flow.add('posted', 36, (c, y) => {
      label(c, s.time, 76, y + 11, 14, sub)
      rect(c, w - 50, y, 32, 22, d ? '#373739' : '#f3f3f6', 4)
      icon(c, paths.more, w - 34, y + 11, blue)
    })
    if (s.likes || s.likers)
      paragraph(
        'likes',
        '♡  ' + (s.likers ? s.likers + ' · ' : '') + s.likes + ' 人赞过',
        86,
        w - 116,
        15,
        blue,
        500,
        9,
        d ? '#282829' : '#f3f3f6',
      )
  } else {
    flow.add('profile', 66, (c, y) => {
      picture(c, lib, s.avatar, 14, y + 12, 42, 42, 21, s.title)
      label(c, s.title, 66, y + 24, 16, fg, 650, 'left', w - 108)
      label(c, s.location, 66, y + 44, 13, sub, 400, 'left', w - 102)
      icon(c, paths.more, w - 24, y + 33, fg)
    })
    flow.add('cover', w, (c, y) => picture(c, lib, s.photos[0], 0, y, w, w, 0))
    flow.add('actions', 74, (c, y) => {
      icon(c, paths.heart, 27, y + 27, '#ed3754', 26, true)
      icon(c, 'M20 16l1 5-6-1a9 9 0 1 1 5-4Z', 68, y + 27, fg, 26)
      icon(c, 'M2 4H22L14 22L10 13ZM10 13L22 4', 107, y + 27, fg, 26)
      icon(c, 'M5 3H19V21L12 16L5 21Z', w - 27, y + 27, fg)
      label(c, s.likes.toLocaleString('zh-CN') + ' 次赞', 16, y + 61, 15, fg, 650)
    })
    paragraph('body', s.title + '   ' + s.body, 16, w - 32, 15)
  }
  for (const a of s.comments) {
    const parent = a.replyTo && s.comments.find((b) => b.id === a.replyTo)
    const prefix = a.name + (parent ? ' 回复 ' + parent.name : '') + '：'
    const x = (moments ? 86 : 16) + (parent ? 14 : 0)
    paragraph(
      a.id,
      prefix + a.text,
      x,
      w - x - (moments ? 30 : 16),
      15,
      moments ? blue : fg,
      400,
      5,
      moments ? (d ? '#282829' : '#f3f3f6') : '',
    )
  }
  if (!moments) paragraph('published', s.time, 16, w - 32, 13, sub)
  flow.add('end', 18, () => {})
}
