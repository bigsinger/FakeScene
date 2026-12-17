import { z } from 'zod'

z.config({ ...z.locales.zhCN(), jitless: true })
export const app = { name: 'FakeScene', version: '1.0.0', render: '1.0', date: '2026-12-17' }
export const uid = () =>
  crypto.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15
    return (c === 'x' ? n : (n & 3) | 8).toString(16)
  })
export const ids = [
  'wechat',
  'whatsapp',
  'telegram',
  'imessage',
  'chatgpt',
  'moments',
  'instagram',
  'mail',
  'call',
] as const
export type Id = (typeof ids)[number]
export type Device = 'ios' | 'android'
type Kind = 'chat' | 'post' | 'mail' | 'call'
function define(label: string, aliases: string, type: Kind, android = false) {
  const supportedDevices: Device[] = android ? ['ios', 'android'] : ['ios']
  return {
    label,
    aliases,
    type,
    supportedDevices,
    version: '1.0',
    outputs:
      type === 'call' ? ['screen'] : type === 'chat' ? ['screen', 'long', 'video'] : ['screen', 'long'],
  }
}
export const templates = {
  wechat: define('微信', 'weixin 聊天 群聊', 'chat', true),
  whatsapp: define('WhatsApp', 'wa 聊天', 'chat', true),
  telegram: define('Telegram', 'tg 电报 聊天', 'chat', true),
  imessage: define('iMessage', '短信 苹果', 'chat'),
  chatgpt: define('ChatGPT', 'ai 人工智能 问答', 'chat'),
  moments: define('朋友圈', '微信 动态', 'post'),
  instagram: define('Instagram', 'ig 帖子', 'post'),
  mail: define('邮件', '邮箱 email', 'mail', true),
  call: define('来电', '电话 通话', 'call'),
}
export const phases = { incoming: '来电', outgoing: '正在呼叫', active: '通话中', ended: '通话已结束' }
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '时间应为 HH:mm')
export const codes = (s: string) => Array.from(s).length
export const plain = (max: number, required = true) =>
  z
    .string()
    .refine((s) => !required || !!s.trim(), '不能为空')
    .refine((s) => codes(s) <= max, '最多 ' + max + ' 字')
    .meta({ minLength: required ? 1 : 0, maxLength: max })
export const roleName = plain(50).refine(
  (s) => s === s.trim() && !/[:：\r\n]/.test(s),
  '昵称不能含冒号、换行或首尾空格',
)
const hash = z.string().regex(/^[a-f0-9]{64}$/, '素材 ID 无效')
const ref = plain(80)
const person = z.strictObject({
  id: ref,
  name: roleName,
  isSelf: z.boolean(),
  avatarAssetId: hash.nullable(),
})
const common = {
  id: ref,
  authorId: ref.optional(),
  displayAt: z.iso
    .datetime({ offset: true, precision: 0 })
    .refine((v) => v.endsWith('+08:00'), '需要东八区时间'),
  quotedId: ref.optional(),
  quote: z.strictObject({ state: z.literal('deleted') }).optional(),
  receipt: z.enum(['sent', 'delivered', 'read']).optional(),
  delayMs: z.int().min(0).max(60000).optional(),
  stamp: z.boolean().optional(),
}
export const messageSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...common, kind: z.literal('text'), payload: z.strictObject({ text: plain(2000) }) }),
  z.strictObject({ ...common, kind: z.literal('image'), payload: z.strictObject({ assetId: hash }) }),
  z.strictObject({
    ...common,
    kind: z.literal('voice'),
    payload: z.strictObject({ seconds: z.int().min(1).max(60) }),
  }),
  z.strictObject({ ...common, kind: z.literal('recall'), payload: z.strictObject({}) }),
  z.strictObject({ ...common, kind: z.literal('system'), payload: z.strictObject({ text: plain(2000) }) }),
])
export const device = z.enum(['ios', 'android'])
const base = {
  title: plain(50),
  templateVersion: z.literal('1.0'),
  device,
  time: clock,
  dark: z.boolean(),
  font: z.enum(['small', 'normal', 'large']),
  status: z.boolean(),
  input: z.boolean(),
  background: hash.nullable(),
  avatar: hash.nullable(),
}
export const mailFields = { address: plain(120), to: plain(120), subject: plain(120), body: plain(10000) }
export const callFields = {
  phase: z.enum(['incoming', 'outgoing', 'active', 'ended']),
  duration: z.int().min(0).max(359999),
}

export const likes = z.int().min(0).max(999999999)
const comment = z.strictObject({ id: ref, name: plain(50), text: plain(2000), replyTo: ref.optional() })
const sceneSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...base,
    type: z.literal('chat'),
    people: z.array(person).min(2).max(30),
    messages: z.array(messageSchema).max(500),
  }),
  z.strictObject({
    ...base,
    type: z.literal('post'),
    body: plain(2000),
    photos: z.array(hash).max(9),
    location: plain(80, false),
    likes,
    likers: plain(2000, false),
    comments: z.array(comment).max(500),
  }),
  z.strictObject({ ...base, type: z.literal('mail'), ...mailFields }),
  z.strictObject({ ...base, type: z.literal('call'), ...callFields }),
])
export type Scene = z.infer<typeof sceneSchema>
export type Chat = Extract<Scene, { type: 'chat' }>
export type Post = Extract<Scene, { type: 'post' }>
export type Person = z.infer<typeof person>
export type Message = z.infer<typeof messageSchema>
export const projectSchema = z.strictObject({
  format: z.literal('fakescene'),
  version: z.literal(2),
  projectId: z.uuid(),
  revision: z.int().nonnegative(),
  name: plain(60),
  active: z.enum(ids),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  appVersion: plain(32),
  timeZone: z.literal('Asia/Shanghai'),
  scenes: z.partialRecord(z.enum(ids), sceneSchema),
})
export const backupSchema = projectSchema.extend({
  assets: z.record(
    hash,
    z.strictObject({
      mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      width: z.int().positive().max(2048),
      height: z.int().positive().max(2048),
      dataBase64: z.string().max(11184812),
    }),
  ),
})
export type Project = z.infer<typeof projectSchema>
export const current = (p: Project) => p.scenes[p.active]!
export const self = (s: Chat) => s.people.find((v) => v.isSelf)!
export const peer = (s: Chat) => s.people.find((v) => !v.isSelf)!
export const who = (s: Chat, m: Message) => s.people.find((v) => v.id === m.authorId)
export function summary(m: Message) {
  switch (m.kind) {
    case 'image':
      return '[图片]'
    case 'voice':
      return '[语音] ' + m.payload.seconds + '″'
    case 'recall':
      return '撤回了一条消息'
    default:
      return m.payload.text
  }
}
export function parse<T>(schema: z.ZodType<T>, data: unknown, path = ''): T {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const error = result.error.issues[0]
  throw Error(
    [path, ...error.path].filter((v) => v !== '').join('.') +
      ' · ' +
      (error.code === 'unrecognized_keys' ? '未知字段 ' + error.keys.join('、') : error.message),
  )
}
export function assetRefs(p: Project) {
  const used = new Map<string, string>()
  for (const [id, s] of Object.entries(p.scenes)) {
    const add = (v: string | null, k: string) => {
      if (v) used.set(v, 'scenes.' + id + '.' + k)
    }
    add(s.avatar, 'avatar')
    add(s.background, 'background')
    if (s.type === 'chat') {
      s.people.forEach((a, i) => add(a.avatarAssetId, 'people.' + i + '.avatarAssetId'))
      s.messages.forEach((m, i) => {
        if (m.kind === 'image') add(m.payload.assetId, 'messages.' + i + '.payload.assetId')
      })
    }
    if (s.type === 'post') s.photos.forEach((v, i) => add(v, 'photos.' + i))
  }
  return used
}
export function checkRelations(p: Project) {
  if (!p.scenes[p.active]) throw Error('active · 当前场景不存在')
  for (const key of Object.keys(p.scenes) as Id[]) {
    const s = p.scenes[key]!,
      t = templates[key]
    const fail = (path: string): never => {
      throw Error('scenes.' + key + '.' + path + ' · 类型、数量或引用无效')
    }
    if (t.type !== s.type) fail('type')
    if (!t.supportedDevices.includes(s.device)) fail('device')
    if (s.type === 'post') {
      if (key === 'instagram' && s.photos.length !== 1) fail('photos')
      const ids = new Set<string>(),
        roots = new Set<string>()
      s.comments.forEach((c, i) => {
        if (ids.has(c.id) || (c.replyTo && !roots.has(c.replyTo))) fail('comments.' + i)
        ids.add(c.id)
        if (!c.replyTo) roots.add(c.id)
      })
    }
    if (s.type !== 'chat') continue
    const people = new Set(s.people.map((v) => v.id)),
      messages = new Set(s.messages.map((v) => v.id))
    if (
      people.size !== s.people.length ||
      s.people.filter((v) => v.isSelf).length !== 1 ||
      new Set(s.people.map((v) => v.name)).size !== people.size ||
      (key !== 'wechat' && people.size > 2)
    )
      fail('people')
    if (people.size === 2 && peer(s).name !== s.title) fail('title')
    if (messages.size !== s.messages.length) fail('messages.id')
    s.messages.forEach((m, i) => {
      const k = 'messages.' + i + '.'
      if (m.authorId ? !people.has(m.authorId) : m.kind !== 'system') fail(k + 'authorId')
      if (m.quotedId && (!messages.has(m.quotedId) || m.quotedId === m.id || m.quote)) fail(k + 'quotedId')
      if (key !== 'wechat' && (!['text', 'image'].includes(m.kind) || m.quotedId || m.quote)) fail(k + 'kind')
    })
  }
  return p
}
export function removeMessage(s: Chat, id: string) {
  s.messages = s.messages.filter((m) => m.id !== id)
  for (const m of s.messages)
    if (m.quotedId === id) {
      delete m.quotedId
      m.quote = { state: 'deleted' }
    }
}
