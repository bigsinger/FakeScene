import { app, clock, codes, roleName, uid, type Chat, type Person, type Message } from './model'
export function dateTime(time: string, day = app.date) {
  return day + 'T' + time + ':00+08:00'
}
export function nextTime(last: string) {
  const local = new Date(Date.parse(last) + 481 * 60000).toISOString()
  return dateTime(local.slice(11, 16), local.slice(0, 10))
}
export const hm = (m: Message) => m.displayAt.slice(11, 16)
export function timeLabel(m: Message, prev?: Message) {
  const day = m.displayAt.slice(0, 10)
  if (prev && day !== prev.displayAt.slice(0, 10)) return day + ' ' + hm(m)
  return !prev || m.stamp || Math.abs(Date.parse(m.displayAt) - Date.parse(prev.displayAt)) >= 300000
    ? hm(m)
    : ''
}
export function parseScript(text: string, s: Chat, append: boolean, create = false) {
  const messages: Message[] = [],
    added: Person[] = [],
    errors: string[] = []
  const names = new Map(s.people.map((a) => [a.name, a.id]))
  const result = { messages, added, errors }
  if (text.length > 5_000_000 || new Blob([text]).size > 5 * 1024 * 1024) {
    errors.push('脚本超过 5 MiB')
    return result
  }
  const count = append ? s.messages.length : 0
  let last = append ? s.messages.at(-1)?.displayAt : undefined
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const raw = line.trim()
    if (!raw) continue
    if (messages.length + count >= 500) {
      errors.push('第 ' + (i + 1) + ' 行起超过 500 条上限')
      break
    }
    const fail = (reason: string) => errors.push('第 ' + (i + 1) + ' 行 · ' + reason)
    const prefix = raw.match(/^(\d{1,2}:\d{2})\s+/)
    const body = raw.slice(prefix?.[0].length ?? 0)
    const idx = body.search(/[:：]/)
    const name = body.slice(0, idx).trim(),
      content = body.slice(idx + 1).trim()
    if (prefix && !clock.safeParse(prefix[1]).success) {
      fail('时间应为 HH:mm')
      continue
    }
    if (idx < 1 || !roleName.safeParse(name).success) {
      fail('请填写 角色名：文本')
      continue
    }
    if (!content || codes(content) > 2000) {
      fail('正文需 1–2000 字')
      continue
    }
    if (!names.has(name)) {
      if (!create || s.people.length < 3) {
        fail('未知角色「' + name + '」')
        continue
      }
      if (names.size >= 30) {
        fail('群聊最多 30 人')
        continue
      }
      const id = uid()
      names.set(name, id)
      added.push({ id, name, avatarAssetId: null, isSelf: false })
    }
    last = prefix ? dateTime(prefix[1], last?.slice(0, 10)) : last ? nextTime(last) : dateTime(s.time)
    messages.push({
      id: uid(),
      kind: 'text',
      authorId: names.get(name),
      payload: { text: content },
      displayAt: last,
    })
  }
  if (!errors.length && !messages.length) errors.push('请输入至少一条消息')
  return result
}
