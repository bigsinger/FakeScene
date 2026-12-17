import { useState } from 'react'
import { ContactRound, Plus, Trash2, X } from 'lucide-react'
import { phases, templates, uid, type Post, type Scene } from '../domain/model'
import { studio } from '../state/studio'
import { Field, ImagePicker, Select, Thumb, Tool } from './common'
import { applyProfile } from '../domain/profiles'
import { Profiles } from './Profiles'
import { ChatEditor } from './ChatEditor'

export function Editor({ scene: s }: { scene: Scene }) {
  const [look, show] = useState(false)
  const [picking, choose] = useState(false)
  const action =
    s.type === 'chat'
      ? s.people.length === 2
        ? '替换对方的名称和头像，保留消息。'
        : '将用户作为新成员加入群聊。'
      : s.type === 'mail'
        ? '替换发件人的名称和头像，保留邮箱地址。'
        : s.type === 'call'
          ? '替换联系人的名称和头像。'
          : '替换发布人的名称和头像。'
  const id = studio.project.active,
    we = id === 'moments',
    chat = s.type === 'chat'
  const label = chat ? '消息' : s.type === 'post' ? '动态' : s.type === 'mail' ? '邮件' : '通话'
  function field(key: string, label: string, type = 'text', rows = 3) {
    const value = Reflect.get(s, key)
    return (
      <Field
        label={label}
        value={value}
        type={type}
        rows={rows}
        set={(v) => studio.change((scene) => Reflect.set(scene, key, type === 'number' ? +v : v), key)}
      />
    )
  }
  const set = (key: string, v: unknown) => studio.change((scene) => Reflect.set(scene, key, v))
  const single = templates[id].supportedDevices.length === 1
  return (
    <main>
      <div className="edit-head">
        <div className="row">
          <h2>内容编辑</h2>
          <span className="grow" />
          <button className="link" onClick={() => choose(true)}>
            <ContactRound />
            选择预置用户
          </button>
        </div>
        {picking && (
          <Profiles
            action={action}
            pick={(user) => studio.change((scene) => applyProfile(scene, user))}
            close={() => choose(false)}
          />
        )}
        <div className="tabs">
          <button aria-pressed={!look} onClick={() => show(false)}>
            {label}内容
          </button>
          <button aria-pressed={look} onClick={() => show(true)}>
            外观设置
          </button>
        </div>
      </div>
      <div className="scroll editor" key={String(look)}>
        {look ? (
          <>
            <Select
              label="设备样式"
              value={s.device}
              items={single ? { ios: 'iPhone（仅支持 iOS）' } : { ios: 'iPhone', android: 'Android' }}
              set={(v) => set('device', v)}
            />
            <div className="two">
              <Select
                label="显示模式"
                value={s.dark ? 'dark' : 'light'}
                items={{ light: '浅色', dark: '深色' }}
                set={(v) => set('dark', v === 'dark')}
              />
              <Select
                label="字体大小"
                value={s.font}
                items={{ small: '较小', normal: '标准', large: '较大' }}
                set={(v) => set('font', v)}
              />
            </div>
            {field('time', '状态栏时间', 'time')}
            <div className="row check">
              <label>
                <input type="checkbox" checked={s.status} onChange={(e) => set('status', e.target.checked)} />{' '}
                状态栏
              </label>
              {(chat || id === 'mail') && (
                <label>
                  <input type="checkbox" checked={s.input} onChange={(e) => set('input', e.target.checked)} />{' '}
                  输入栏
                </label>
              )}
            </div>
            <div className="row media">
              {s.background && <Thumb id={s.background} />}
              <ImagePicker title="自定义背景" onPick={(v) => set('background', v)} />
              {s.background && (
                <button className="link" onClick={() => set('background', null)}>
                  移除
                </button>
              )}
            </div>
            {!chat && (
              <div className="row media">
                <Thumb id={s.avatar} avatar name={s.title} />
                <ImagePicker title="更换头像" onPick={(v) => set('avatar', v)} />
              </div>
            )}
            <div className="note">外观按模板保存。预览缩放不影响图片尺寸，成品底部保留模拟标识。</div>
          </>
        ) : s.type === 'chat' ? (
          <ChatEditor s={s} />
        ) : s.type === 'post' ? (
          <>
            {field('title', we ? '发布人' : '账号')}
            {field('body', '发布文案', 'area')}
            <PostImages post={s} moments={we} />
            {field('location', '位置')}
            <div className="two">
              {field('time', '发布时间', 'time')}
              {field('likes', '点赞数', 'number')}
            </div>
            {we && field('likers', '点赞名单')}
            <Comments post={s} />
          </>
        ) : s.type === 'mail' ? (
          <>
            <div className="two">
              {field('title', '发件人')}
              {field('time', '邮件时间', 'time')}
            </div>
            {field('address', '发件地址')}
            {field('to', '收件地址')}
            {field('subject', '邮件主题')}
            {field('body', '邮件正文', 'area', 10)}
          </>
        ) : (
          <>
            {field('title', '联系人')}
            <Select label="通话状态" items={phases} value={s.phase} set={(v) => set('phase', v)} />
            {field('duration', '通话时长（秒）', 'number')}
            <p className="note">通话中和已结束时显示设置的时长。画面按钮仅用于展示。</p>
          </>
        )}
      </div>
    </main>
  )
}
function PostImages({ post, moments }: { post: Post; moments: boolean }) {
  const change = (fn: (photos: string[]) => void) => studio.change((scene) => fn((scene as Post).photos))
  return (
    <div className="media">
      <div className="photos">
        {post.photos.map((id, i) => (
          <div key={i}>
            <Thumb id={id} />
            {moments && (
              <Tool name={'移除配图 ' + (i + 1)} onClick={() => change((a) => a.splice(i, 1))}>
                <X />
              </Tool>
            )}
          </div>
        ))}
      </div>
      {(!moments || post.photos.length < 9) && (
        <ImagePicker
          title={moments ? '添加配图' : '更换配图'}
          onPick={(id) =>
            change((a) => {
              if (moments) a.push(id)
              else a[0] = id
            })
          }
        />
      )}
    </div>
  )
}
function Comments({ post }: { post: Post }) {
  const [commentId, choose] = useState('')
  const change = (fn: (p: Post) => void, key?: string) => studio.change((s) => fn(s as Post), key)
  return (
    <>
      <h3>评论</h3>
      {commentId && (
        <Profiles
          action="评论仅使用所选用户的名称。"
          pick={(user) =>
            change((p) => {
              p.comments.find((c) => c.id === commentId)!.name = user.name
            })
          }
          close={() => choose('')}
        />
      )}
      {post.comments.map((c, i) => (
        <div className="comment" key={c.id}>
          <div className="row">
            <Field
              label="昵称"
              value={c.name}
              set={(v) => change((p) => (p.comments[i].name = v), c.id + '.name')}
            />
            <Select
              label="回复对象"
              value={c.replyTo ?? ''}
              items={{
                '': '直接评论',
                ...Object.fromEntries(
                  post.comments
                    .slice(0, i)
                    .filter((a) => !a.replyTo)
                    .map((a) => [a.id, a.name]),
                ),
              }}
              set={(v) => {
                if (v && post.comments.some((a) => a.replyTo === c.id)) return
                change((p) => {
                  p.comments[i].replyTo = v || undefined
                })
              }}
            />
            <Tool name={'选择评论用户 ' + (i + 1)} onClick={() => choose(c.id)}>
              <ContactRound />
            </Tool>
            <Tool
              name="删除评论"
              onClick={() =>
                change((p) => {
                  p.comments.splice(i, 1)
                  for (const a of p.comments) if (a.replyTo === c.id) delete a.replyTo
                })
              }
            >
              <Trash2 />
            </Tool>
          </div>
          <Field
            label="评论内容"
            value={c.text}
            set={(v) => change((p) => (p.comments[i].text = v), c.id + '.text')}
          />
        </div>
      ))}
      <button
        className="link"
        disabled={post.comments.length >= 500}
        onClick={() => change((p) => p.comments.push({ name: '小程', id: uid(), text: '期待！' }))}
      >
        <Plus />
        添加评论
      </button>
    </>
  )
}
