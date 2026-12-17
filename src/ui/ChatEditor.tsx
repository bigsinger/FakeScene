import { useState } from 'react'
import {
  ContactRound,
  ArrowDown,
  ArrowUp,
  Copy,
  Ellipsis,
  GripVertical,
  Plus,
  Repeat,
  Trash2,
  Upload,
  UsersRound,
} from 'lucide-react'
import {
  app,
  checkRelations,
  current,
  parse,
  peer,
  projectSchema,
  removeMessage,
  roleName,
  self,
  summary,
  uid,
  who,
  type Chat,
  type Message,
  type Person,
} from '../domain/model'
import { dateTime, hm, nextTime, parseScript } from '../domain/script'
import { assignMember } from '../domain/profiles'
import { Profiles } from './Profiles'
import { studio } from '../state/studio'
import { library } from '../storage/assets'
import { Field, ImagePicker, Modal, Select, Thumb, Tool, errorText, useDecoding, type Close } from './common'

function modify(fn: (s: Chat) => void, key?: string) {
  studio.change((s) => fn(s as Chat), key)
}
const reveal = (i: number) =>
  requestAnimationFrame(() => document.getElementById('row-' + i)?.scrollIntoView({ block: 'nearest' }))
const names = (people: Person[]) => Object.fromEntries(people.map((p) => [p.id, p.name]))
export function ChatEditor({ s }: { s: Chat }) {
  const we = studio.project.active === 'wechat'
  const [panel, show] = useState(''),
    [selected, select] = useState(0)
  const close = () => show('')
  const messages = s.messages,
    n = messages.length
  const move = (a: number, b: number) => {
    if (a < 0 || a >= n || b < 0 || b >= n || a === b) return
    modify((s) => {
      s.messages.splice(b, 0, ...s.messages.splice(a, 1))
    })
    reveal(b)
    close()
  }
  const group = s.people.length > 2
  const reverse = messages.findIndex((m, i) => i > 0 && m.displayAt < messages[i - 1].displayAt)
  return (
    <>
      <div className="row title-input">
        <Field
          inline
          label={group ? '群聊名称' : studio.project.active === 'chatgpt' ? '助手名称' : '对话名称'}
          value={s.title}
          set={(v) =>
            modify((a) => {
              a.title = v
              if (!group) peer(a).name = v
            }, 'title')
          }
        />
        <Tool name={we ? '成员与群聊' : '编辑成员'} onClick={() => show('people')}>
          <UsersRound />
        </Tool>
      </div>
      <div className="row list-head">
        <h3>消息列表</h3>
        <span className="count">{n}</span>
        <span className="grow" />
        <button className="link" onClick={() => show('batch')}>
          <Upload />
          批量导入
        </button>
      </div>
      {reverse >= 0 && <p className="notice">第 {reverse + 1} 条时间倒序，已保留消息顺序。请确认日期。</p>}
      {!n && <p className="note">暂无消息，添加后即可预览和导出。</p>}
      <div className="messages">
        {messages.map((m, i) => {
          const author = who(s, m)
          const open = (name: string) => {
            select(i)
            show(name)
          }
          return (
            <div
              id={'row-' + i}
              className="message"
              key={m.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const from = e.dataTransfer.getData('application/x-fakescene')
                if (from) move(Number(from), i)
              }}
            >
              <span
                title="拖动排序"
                className="grip"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('application/x-fakescene', String(i))}
              >
                <GripVertical />
              </span>
              <button
                className="item"
                aria-label={'编辑第 ' + (i + 1) + ' 条消息'}
                onClick={() => open('edit')}
              >
                {author && <Thumb avatar id={author.avatarAssetId} name={author.name} />}
                <span className="copy">
                  <b>{author?.name ?? '系统'}</b>
                  {m.kind === 'image' ? (
                    <Thumb id={m.payload.assetId} />
                  ) : (
                    <span className="excerpt">{summary(m)}</span>
                  )}
                  {m.quote && <small>原消息已删除</small>}
                  {m.quotedId && (
                    <small>引用 · {summary(messages.find((r) => r.id === m.quotedId)!).slice(0, 24)}</small>
                  )}
                </span>
                <time>{hm(m)}</time>
              </button>
              <Tool name={'第 ' + (i + 1) + ' 条更多操作'} onClick={() => open('options')}>
                <Ellipsis />
              </Tool>
            </div>
          )
        })}
      </div>
      <button
        className="add"
        disabled={n >= 500}
        onClick={() => {
          select(n)
          show('edit')
        }}
      >
        <Plus />
        {n >= 500 ? '已达 500 条上限' : '添加消息'}
      </button>
      {panel === 'edit' && <MessageForm s={s} index={selected} we={we} close={close} />}
      {panel === 'options' && (
        <Modal title={'第 ' + (selected + 1) + ' 条消息'} close={close}>
          <div className="two options">
            <button className="btn" disabled={!selected} onClick={() => move(selected, selected - 1)}>
              <ArrowUp />
              上移
            </button>
            <button
              className="btn"
              disabled={selected === n - 1}
              onClick={() => move(selected, selected + 1)}
            >
              <ArrowDown />
              下移
            </button>
            <button
              className="btn"
              disabled={n >= 500}
              onClick={() => {
                modify((a) => a.messages.splice(selected + 1, 0, { ...a.messages[selected], id: uid() }))
                close()
                reveal(selected + 1)
              }}
            >
              <Copy />
              复制
            </button>
            <button
              className="btn"
              disabled={messages[selected].kind === 'system'}
              onClick={() => {
                modify((a) => {
                  const m = a.messages[selected]
                  m.authorId = m.authorId === self(a).id ? peer(a).id : self(a).id
                })
                close()
              }}
            >
              <Repeat />
              交换发送方
            </button>
            <button
              className="btn danger"
              onClick={() => {
                modify((a) => removeMessage(a, messages[selected].id))
                close()
              }}
            >
              <Trash2 />
              删除
            </button>
            <button className="btn primary" onClick={() => show('edit')}>
              编辑消息
            </button>
          </div>
        </Modal>
      )}
      {panel === 'batch' && <Batch s={s} close={close} />}
      {panel === 'people' && <People s={s} we={we} close={close} />}
    </>
  )
}
function MessageForm({ s, index, close, we }: { s: Chat; index: number; we: boolean } & Close) {
  const decoding = useDecoding()
  const old = s.messages[index],
    last = s.messages.at(-1)
  const time = old?.displayAt ?? (last ? nextTime(last.displayAt) : dateTime(s.time, app.date))
  const [at, setAt] = useState(time.slice(0, 16))
  const [kind, setKind] = useState<string>(old?.kind ?? 'text')
  const [author, send] = useState(old?.authorId ?? (last?.authorId === peer(s).id ? self(s) : peer(s)).id)
  const [text, setText] = useState(old && 'text' in old.payload ? old.payload.text : '')
  const [image, setImage] = useState(old?.kind === 'image' ? old.payload.assetId : library.art.camp)
  const [seconds, setSeconds] = useState(old?.kind === 'voice' ? old.payload.seconds : 5)
  const [quote, quoteTo] = useState(old?.quotedId ?? (old?.quote ? '__deleted' : ''))
  const [stamp, toggle] = useState(old?.stamp ?? false)
  const [receipt, setReceipt] = useState<string>(old?.receipt ?? 'read')
  const [error, fail] = useState('')
  function submit() {
    try {
      const payload =
        kind === 'image'
          ? { assetId: image }
          : kind === 'voice'
            ? { seconds }
            : kind === 'recall'
              ? {}
              : { text }
      const m = {
        id: old?.id ?? uid(),
        kind,
        authorId: kind === 'system' ? undefined : author,
        displayAt: at + ':00+08:00',
        payload,
        stamp,
        delayMs: old?.delayMs,
        ...(!we ? { receipt } : {}),
        ...(quote && kind !== 'system' && kind !== 'recall'
          ? quote === '__deleted'
            ? { quote: { state: 'deleted' } }
            : { quotedId: quote }
          : {}),
      }
      modify((a) => {
        a.messages[index] = m as Message
      })
      close()
      reveal(index)
    } catch (e) {
      fail(errorText(e))
    }
  }
  const kinds: Record<string, string> = { text: '文字', image: '图片' }
  if (we) Object.assign(kinds, { voice: '语音', recall: '撤回', system: '系统行' })
  return (
    <Modal
      title={old ? '编辑消息' : '添加消息'}
      close={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={decoding} onClick={submit}>
            {old ? '保存修改' : '添加'}
          </button>
        </>
      }
    >
      <div className="two">
        {kind !== 'system' && <Select label="发送人" items={names(s.people)} value={author} set={send} />}
        <Select label="消息类型" items={kinds} value={kind} set={setKind} />
      </div>
      <Field label="消息时间" type="datetime-local" value={at} set={setAt} />
      {(kind === 'text' || kind === 'system') && (
        <Field type="area" label="消息正文" value={text} set={setText} />
      )}
      {kind === 'image' && (
        <div className="row media">
          <Thumb id={image} />
          <ImagePicker title="更换图片" onPick={setImage} />
        </div>
      )}
      {kind === 'voice' && (
        <Field label="语音时长（1–60 秒）" type="number" value={seconds} set={(v) => setSeconds(+v)} />
      )}
      {we && kind !== 'system' && kind !== 'recall' && (
        <Select
          label="引用消息"
          value={quote}
          set={quoteTo}
          items={{
            '': '不引用',
            ...(old?.quote ? { __deleted: '原消息已删除' } : {}),
            ...Object.fromEntries(
              s.messages
                .filter((m) => m !== old)
                .map((m) => [m.id, (who(s, m)?.name ?? '系统') + ' · ' + summary(m).slice(0, 26)]),
            ),
          }}
        />
      )}
      {we && (
        <label>
          <input type="checkbox" checked={stamp} onChange={(e) => toggle(e.target.checked)} /> 单独显示时间
        </label>
      )}
      {['whatsapp', 'telegram', 'imessage'].includes(studio.project.active) && author === self(s).id && (
        <Select
          label="发送状态"
          items={{ sent: '已发送', delivered: '已送达', read: '已读' }}
          value={receipt}
          set={setReceipt}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
function Batch({ s, close }: { s: Chat } & Close) {
  const [value, write] = useState(''),
    [mode, setMode] = useState('append'),
    [create, toggle] = useState(false)
  const append = mode === 'append'
  const { messages, errors, added } = parseScript(value, s, append, create)
  const total = messages.length + (append ? s.messages.length : 0)
  return (
    <Modal
      title="批量导入消息"
      close={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={!!errors.length}
            onClick={() => {
              modify((s) => {
                s.people.push(...added)
                s.messages = append ? [...s.messages, ...messages] : messages
              })
              close()
              reveal(total - 1)
            }}
          >
            确认导入
          </button>
        </>
      }
    >
      <p>每行一条，时间可省略。当前角色为 {s.people.map((p) => p.name).join('、')}。</p>
      <textarea
        aria-label="批量脚本"
        rows={7}
        placeholder={'10:24 ' + peer(s).name + '：这周末去露营吧？\n' + self(s).name + '：好呀，几点出发？'}
        value={value}
        onChange={(e) => write(e.target.value)}
      />
      <Select
        label="导入方式"
        value={mode}
        set={setMode}
        items={{ append: '追加到末尾', replace: '替换全部消息' }}
      />
      {s.people.length > 2 && (
        <label>
          <input type="checkbox" checked={create} onChange={(e) => toggle(e.target.checked)} />{' '}
          确认新增脚本中的陌生成员
        </label>
      )}
      {!!added.length && <p>新增成员 · {added.map((p) => p.name).join('、')}</p>}
      <div className="note">
        已识别 {messages.length} 条消息 · 导入后共 {total} 条
        {messages.length > 0 && (
          <>
            <br />
            首条 · {summary(messages[0]).slice(0, 50)}
            <br />
            末条 · {summary(messages.at(-1)!).slice(0, 50)}
          </>
        )}
      </div>
      {!!value && !!errors.length && <p role="alert">{errors.join('\n')}</p>}
    </Modal>
  )
}
function People({ s, we, close }: { s: Chat; we: boolean } & Close) {
  const decoding = useDecoding()
  const [picker, choose] = useState<{ memberId?: string } | null>(null)
  const [people, set] = useState(s.people),
    [messages, change] = useState(s.messages)
  const [remove, target] = useState(''),
    [assignee, assign] = useState(''),
    [error, fail] = useState('')
  const replace = (id: string, props: Partial<Person>) =>
    set(people.map((v) => (v.id === id ? { ...v, ...props } : v)))
  function save() {
    try {
      const p = structuredClone(studio.project),
        scene = current(p) as Chat
      for (const a of people) parse(roleName, a.name, '成员昵称')
      if (new Set(people.map((v) => v.name)).size !== people.length) throw Error('成员昵称不能重复')
      Object.assign(scene, {
        people,
        messages,
        title:
          people.length === 2
            ? people.find((v) => !v.isSelf)!.name
            : s.people.length === 2
              ? '周末露营群'
              : s.title,
      })
      checkRelations(parse(projectSchema, p))
      modify((a) => Object.assign(a, scene))
      close()
    } catch (e) {
      fail(errorText(e))
    }
  }
  return (
    <Modal
      title={we ? '成员与群聊' : '编辑成员'}
      close={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!!remove || decoding} onClick={save}>
            保存成员
          </button>
        </>
      }
    >
      {people.map((p, i) => (
        <div className="row member" key={p.id}>
          <Thumb id={p.avatarAssetId} name={p.name} avatar />
          <Field
            label={p.isSelf ? '我的昵称' : '成员 ' + (i + 1)}
            value={p.name}
            set={(name) => replace(p.id, { name })}
          />
          <Tool
            name={p.isSelf ? '从预置用户选择自己' : '从预置用户选择成员 ' + (i + 1)}
            onClick={() => choose({ memberId: p.id })}
          >
            <ContactRound />
          </Tool>
          <ImagePicker title="头像" onPick={(avatarAssetId) => replace(p.id, { avatarAssetId })} />
          {!p.isSelf && people.length > 2 && (
            <Tool
              name={'移除' + p.name}
              onClick={() => {
                target(p.id)
                assign('')
              }}
            >
              <Trash2 />
            </Tool>
          )}
        </div>
      ))}
      {picker && (
        <Profiles
          action={picker.memberId ? '替换此成员的名称和头像，保留消息。' : '将预置用户添加为群成员。'}
          pick={(user) => {
            const next = structuredClone(people)
            assignMember(next, user, picker.memberId)
            set(next)
            fail('')
          }}
          close={() => choose(null)}
        />
      )}
      {we && !remove && (
        <button className="link add-profile" disabled={people.length >= 30} onClick={() => choose({})}>
          <ContactRound />
          从预置用户添加
        </button>
      )}
      {remove ? (
        <div className="note">
          <Select
            label={'将「' + people.find((v) => v.id === remove)?.name + '」的消息改派给'}
            items={{ '': '请选择', ...names(people.filter((v) => v.id !== remove)) }}
            value={assignee}
            set={assign}
          />
          <div className="row">
            <button onClick={() => target('')}>取消</button>
            <button
              className="btn tiny"
              disabled={!assignee}
              onClick={() => {
                set(people.filter((v) => v.id !== remove))
                change(messages.map((m) => (m.authorId === remove ? { ...m, authorId: assignee } : m)))
                target('')
              }}
            >
              确认改派并移除
            </button>
          </div>
        </div>
      ) : (
        we && (
          <button
            className="link"
            disabled={people.length >= 30}
            onClick={() =>
              set([
                ...people,
                { id: uid(), name: '新成员' + (people.length + 1), avatarAssetId: null, isSelf: false },
              ])
            }
          >
            <Plus />
            {people.length === 2 ? '添加成员，转为群聊' : '添加成员'}
          </button>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
