import { z } from 'zod'
import {
  app,
  callFields,
  checkRelations,
  clock,
  device,
  ids,
  likes,
  mailFields,
  parse,
  plain,
  projectSchema,
  templates,
  uid,
  type Id,
  type Scene,
  type Project,
  type Message,
} from './model'
import { dateTime } from './script'
import examples from './examples.json'
export type Defaults = { peer: string; me: string; camp: string }
const base = { title: plain(50), me: plain(30), time: clock, device, dark: z.boolean() }
const oldMessage = { id: plain(80), by: z.enum(['me', 'peer']), time: clock }
const v1chat = z.strictObject({
  ...base,
  messages: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({ ...oldMessage, type: z.literal('text'), text: plain(2000) }),
        z.strictObject({ ...oldMessage, type: z.literal('image'), src: z.string() }),
      ]),
    )
    .max(500),
})
const v1post = z.strictObject({
  ...base,
  body: plain(2000),
  location: plain(80, false),
  likes,
  comment: plain(200, false),
  photo: z.string(),
})
const v1mail = z.strictObject({ ...base, ...mailFields })
const v1call = z.strictObject({ ...base, ...callFields })
const v1 = z.strictObject({
  version: z.literal(1),
  format: z.literal('fakescene'),
  active: z.enum(ids),
  name: plain(60),
  scenes: z.partialRecord(z.enum(ids), z.unknown()),
})
export function createProject(name: string, active: Id, scenes: Project['scenes']): Project {
  const now = new Date().toISOString()
  return {
    name,
    active,
    scenes,
    format: 'fakescene',
    version: 2,
    projectId: uid(),
    revision: 0,
    timeZone: 'Asia/Shanghai',
    createdAt: now,
    updatedAt: now,
    appVersion: app.version,
  }
}
async function convert(
  key: Id,
  raw: unknown,
  art: Defaults,
  resolve?: (src: string) => Promise<string>,
  warn?: (t: string) => void,
): Promise<Scene> {
  const path = 'scenes.' + key,
    t = templates[key]
  const { title, dark, time, me, device } = parse(z.object(base), raw, path)
  if (key === 'imessage' && device !== 'ios') throw Error(path + '.device · 仅支持 iOS')
  if (!t.supportedDevices.includes(device)) warn?.(t.label + ' 仅支持 iOS，已切换设备')
  const settings = {
    title,
    dark,
    time,
    device: t.supportedDevices.includes(device) ? device : ('ios' as const),
    templateVersion: '1.0' as const,
    font: 'normal' as const,
    input: true,
    status: true,
    background: null,
    avatar: art.peer,
  }
  async function picture(src: string, field: string) {
    if (src === 'camp') return art.camp
    if (resolve && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(src)) {
      try {
        return await resolve(src)
      } catch {
        throw Error(path + '.' + field + ' · 图片解码失败或超限')
      }
    }
    throw Error(path + '.' + field + ' · 仅支持内嵌图片')
  }
  switch (t.type) {
    case 'chat': {
      const { messages: old } = parse(v1chat, raw, path),
        messages: Message[] = []
      for (const [i, m] of old.entries()) {
        const head = { id: m.id, authorId: m.by, displayAt: dateTime(m.time) }
        if (i && m.time < old[i - 1].time) warn?.(t.label + ' 第 ' + (i + 1) + ' 条时间倒序，请确认日期')
        messages.push(
          m.type === 'image'
            ? { ...head, kind: 'image', payload: { assetId: await picture(m.src, 'messages.' + i + '.src') } }
            : { ...head, kind: 'text', payload: { text: m.text } },
        )
      }
      return {
        ...settings,
        type: 'chat',
        avatar: null,
        people: [
          { id: 'peer', isSelf: false, name: title, avatarAssetId: art.peer },
          { id: 'me', isSelf: true, name: me, avatarAssetId: art.me },
        ],
        messages,
      }
    }
    case 'post': {
      const { body, location, likes, comment, photo } = parse(v1post, raw, path)
      return {
        ...settings,
        type: 'post',
        body,
        location,
        likes,
        likers: '',
        photos: [await picture(photo, 'photo')],
        comments: comment ? [{ name: key === 'moments' ? '江远' : 'river', id: 'c1', text: comment }] : [],
      }
    }
    case 'mail': {
      const { to, subject, address, body } = parse(v1mail, raw, path)
      return { ...settings, type: 'mail', to, subject, address, body }
    }
    case 'call': {
      const { phase, duration } = parse(v1call, raw, path)
      return { ...settings, type: 'call', phase, duration }
    }
  }
}
export async function migratePrototypeV1(
  input: unknown,
  art: Defaults,
  resolve?: (src: string) => Promise<string>,
  warn?: (t: string) => void,
) {
  const p = parse(v1, input)
  const out = createProject(p.name, p.active, {})
  for (const id of Object.keys(p.scenes) as Id[])
    out.scenes[id] = await convert(id, p.scenes[id], art, resolve, warn)
  return checkRelations(parse(projectSchema, out))
}
export const initial = (id: Id, art: Defaults) => convert(id, examples.scenes[id], art)
export const fresh = async (art: Defaults) =>
  createProject(examples.name, 'wechat', { wechat: await initial('wechat', art) })
