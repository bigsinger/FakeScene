import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import { ImagePlus, X } from 'lucide-react'
import { library } from '../storage/assets'
import { studio } from '../state/studio'
export const errorText = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请重试')
export type Close = { close: () => void }
export function Tool({
  name,
  children,
  ...props
}: { name: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="tool" title={name} aria-label={name} {...props}>
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
  footer,
}: { title: string; children: ReactNode; footer?: ReactNode } & Close) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const trigger = document.activeElement as HTMLElement | null
    el.showModal()
    return () => {
      el.close()
      trigger?.focus({ preventScroll: true })
      queueMicrotask(() => {
        if (!document.querySelector('dialog[open]'))
          library.collect([studio.project, ...studio.undo, ...studio.redo])
      })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-head">
        <h3>{title}</h3>
        <Tool name="关闭" onClick={close}>
          <X />
        </Tool>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </dialog>
  )
}
export function Field({
  label,
  value,
  set,
  type = 'text',
  rows = 3,
  inline = false,
}: {
  label: string
  value: string | number
  set: (v: string) => void
  type?: string
  rows?: number
  inline?: boolean
}) {
  const [error, fail] = useState(''),
    [draft, write] = useState<string | null>(null)
  const composing = useRef(false)
  function update(v: string) {
    write(v)
    if (composing.current) return
    try {
      if (type === 'number' && !v) throw Error('请输入数字')
      set(v)
      fail('')
    } catch (e) {
      fail(errorText(e))
    }
  }
  const props = {
    value: draft ?? value,
    'aria-label': label,
    'aria-invalid': !!error,
    onChange: (e: { target: { value: string } }) => update(e.target.value),
    onBlur: () => {
      studio.endMerge()
      write(null)
      fail('')
    },
    onCompositionStart: () => {
      composing.current = true
    },
    onCompositionEnd: (e: { currentTarget: { value: string } }) => {
      composing.current = false
      update(e.currentTarget.value)
    },
  }
  return (
    <label className={'field ' + (inline ? 'inline' : '')}>
      <span>{label}</span>
      {type === 'area' ? <textarea rows={rows} {...props} /> : <input type={type} {...props} />}
      {error && <small role="alert">{error}</small>}
    </label>
  )
}
export function Select({
  label,
  value,
  items,
  set,
}: {
  label: string
  value: string
  items: Record<string, string>
  set: (v: string) => void
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {Object.entries(items).map(([id, t]) => (
          <option key={id} value={id}>
            {t}
          </option>
        ))}
      </select>
    </label>
  )
}
let pending = 0
const imageListeners = new Set<() => void>()
function reportPending(delta: number) {
  pending += delta
  imageListeners.forEach((fn) => fn())
}
function subscribe(fn: () => void) {
  imageListeners.add(fn)
  return () => {
    imageListeners.delete(fn)
  }
}
export const useDecoding = () => useSyncExternalStore(subscribe, () => pending > 0)
export function ImagePicker({
  title = '选择图片',
  onPick,
}: {
  title?: string
  onPick: (id: string) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [error, fail] = useState(''),
    [busy, setBusy] = useState(false)
  return (
    <div className="picker">
      <button className="btn tiny" disabled={busy} onClick={() => file.current?.click()}>
        <ImagePlus />
        {busy ? '读取中…' : title}
      </button>
      <input
        hidden
        ref={file}
        aria-label={title}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          e.target.value = ''
          setBusy(true)
          reportPending(1)
          fail('')
          const p = studio.project
          try {
            const id = await library.add(f)
            if (p !== studio.project || !file.current) throw Error('项目已更改，请重新选择')
            onPick(id)
          } catch (e) {
            fail(errorText(e))
          } finally {
            reportPending(-1)
            setBusy(false)
          }
        }}
      />
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
export function Thumb({
  id,
  name = '',
  avatar = false,
}: {
  id: string | null
  name?: string
  avatar?: boolean
}) {
  const url = id && library.items.get(id)?.url
  return url ? (
    <img className={avatar ? 'avatar' : 'thumb'} src={url} alt={avatar ? '头像' : '配图'} />
  ) : (
    <span className="avatar fallback">{name.slice(0, 1)}</span>
  )
}
