import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { createProfile, type Profile } from '../domain/profiles'
import { avatarBlob, listProfiles, loadAvatar, writeProfile } from '../storage/profiles'
import { Field, ImagePicker, Modal, Tool, errorText, useDecoding, type Close } from './common'

function Avatar({ user }: { user: Profile }) {
  const [url, show] = useState('')
  const id = user.avatarAssetId
  useEffect(() => {
    let active = true,
      src = ''
    if (id)
      avatarBlob(id)
        .then((blob) => {
          if (active) {
            src = URL.createObjectURL(blob)
            show(src)
          }
        })
        .catch(() => show(''))
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [id])
  return id && url ? (
    <img className="avatar" src={url} alt={user.name + '的头像'} />
  ) : (
    <span className="avatar fallback">{Array.from(user.name)[0] || '?'}</span>
  )
}

type Props = Close & { action?: string; pick?: (profile: Profile) => void }
export function Profiles({ close, action, pick }: Props) {
  const [users, setUsers] = useState<Profile[]>([])
  const [draft, edit] = useState<Profile | null>(null)
  const [deleting, confirm] = useState(false)
  const [query, search] = useState(''),
    [error, fail] = useState('')
  const [busy, setBusy] = useState(true)
  const decoding = useDecoding()
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    listProfiles()
      .then(setUsers)
      .catch(() => fail('无法打开预置用户库，请检查浏览器站点存储权限。'))
      .finally(() => setBusy(false))
    return () => {
      active.current = false
    }
  }, [])
  const matches = users.filter((p) =>
    (p.name + ' ' + p.remark).toLowerCase().includes(query.trim().toLowerCase()),
  )
  function begin(p: Profile | null, remove = false) {
    edit(p)
    confirm(remove)
    fail('')
  }
  async function choose(p: Profile) {
    if (!pick) {
      begin(p)
      return
    }
    setBusy(true)
    try {
      await loadAvatar(p)
      if (!active.current) return
      pick(p)
      close()
    } catch (e) {
      fail(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (!draft) return
    setBusy(true)
    try {
      await writeProfile(draft, deleting)
      setUsers(await listProfiles())
      search('')
      begin(null)
    } catch (e) {
      fail(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const title = draft
    ? deleting
      ? '删除预置用户'
      : draft.revision
        ? '编辑预置用户'
        : '添加预置用户'
    : pick
      ? '选择预置用户'
      : '预置用户'
  return (
    <Modal
      title={title}
      close={close}
      footer={
        draft ? (
          <>
            <button className="btn" disabled={busy} onClick={() => begin(null)}>
              取消
            </button>
            <button
              className={'btn ' + (deleting ? 'danger' : 'primary')}
              disabled={busy || decoding}
              onClick={save}
            >
              {deleting ? '确认删除' : '保存用户'}
            </button>
          </>
        ) : (
          <button className="btn primary" disabled={busy} onClick={() => begin(createProfile())}>
            <Plus />
            添加用户
          </button>
        )
      }
    >
      {draft ? (
        deleting ? (
          <p>从用户库删除「{draft.name}」？已使用该用户的场景会保留原有名称和头像。</p>
        ) : (
          <>
            <div className="profile-photo row">
              <Avatar key={draft.avatarAssetId} user={draft} />
              <ImagePicker title="上传头像" onPick={(avatarAssetId) => edit({ ...draft, avatarAssetId })} />
              {draft.avatarAssetId && (
                <button className="link" onClick={() => edit({ ...draft, avatarAssetId: null })}>
                  移除
                </button>
              )}
            </div>
            <Field label="名称" value={draft.name} set={(name) => edit({ ...draft, name })} />
            <Field
              label="备注"
              type="area"
              rows={2}
              value={draft.remark}
              set={(remark) => edit({ ...draft, remark })}
            />
            <small>备注仅用于查找和区分用户，不会写入场景和项目备份。</small>
          </>
        )
      ) : (
        <>
          <small>{action ?? '用户保存在当前浏览器，可在不同项目中重复使用。'}</small>
          <div className="search">
            <Search />
            <input
              type="search"
              aria-label="搜索预置用户"
              placeholder="搜索名称或备注"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <fieldset disabled={busy}>
            {matches.map((user) => (
              <div className="profile-row row" key={user.id}>
                <button
                  className="profile-main"
                  aria-label={(pick ? '选择' : '查看') + user.name}
                  onClick={() => choose(user)}
                >
                  <Avatar key={user.avatarAssetId} user={user} />
                  <span>
                    <b>{user.name}</b>
                    <small>{user.remark || '暂无备注'}</small>
                  </span>
                  {pick && <ChevronRight />}
                </button>
                <Tool name={'编辑用户 ' + user.name} onClick={() => begin(user)}>
                  <Pencil />
                </Tool>
                <Tool name={'删除用户 ' + user.name} onClick={() => begin(user, true)}>
                  <Trash2 />
                </Tool>
              </div>
            ))}
            {!busy && !matches.length && !error && (
              <p className="note">{query ? '没有匹配的用户。' : '还没有预置用户，可以添加一位。'}</p>
            )}
          </fieldset>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
