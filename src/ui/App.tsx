import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  ContactRound,
  ChevronDown,
  CircleHelp,
  CloudCheck,
  Download,
  LayoutGrid,
  Pencil,
  Redo2,
  Search,
  Smartphone,
  Undo2,
} from 'lucide-react'
import { app, ids, templates, type Id } from '../domain/model'
import { studio, conflict, memory, saved } from '../state/studio'
import { library } from '../storage/assets'
import { layout } from '../render/layout'
import { Profiles } from './Profiles'
import { Editor } from './Editor'
import { Preview, type View } from './Preview'
import { Projects, saveJSON } from './Projects'
import { Export } from './Export'
import { Modal, Tool, errorText, useDecoding } from './common'
import brand from '../art/brand.svg'
const logos = import.meta.glob('../art/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>
function Navigation({
  active,
  select,
  help,
  profiles,
}: {
  profiles: () => void
  active: Id
  select: (id: Id) => void
  help: () => void
}) {
  const [query, search] = useState('')
  const results = ids.filter((id) =>
    (id + ' ' + templates[id].label + ' ' + templates[id].aliases)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <aside>
      <div className="nav-head">
        <h2>模板库</h2>
        <div className="search">
          <Search />
          <input
            type="search"
            placeholder="搜索模板…"
            aria-label="搜索模板"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <div className="scroll nav-list">
        {['聊天消息', '社交动态', '更多'].map((title, i) => {
          const group = results.filter((id) =>
            i === 0
              ? templates[id].type === 'chat'
              : i === 1
                ? templates[id].type === 'post'
                : ['mail', 'call'].includes(id),
          )
          return (
            !!group.length && (
              <details open key={title}>
                <summary>
                  {title}
                  <ChevronDown />
                </summary>
                {group.map((id) => (
                  <button
                    className="template"
                    key={id}
                    aria-pressed={id === active}
                    onClick={() => select(id)}
                  >
                    <img src={logos['../art/' + id + '.svg']} alt="" />
                    {templates[id].label}
                  </button>
                ))}
              </details>
            )
          )
        })}
        {!results.length && (
          <div className="note">
            没有匹配的模板。
            <button className="link" onClick={() => search('')}>
              清除搜索
            </button>
          </div>
        )}
      </div>
      <button className="help profile-nav" onClick={profiles}>
        <ContactRound />
        预置用户
      </button>
      <button className="help" onClick={help}>
        <CircleHelp />
        使用帮助
        <span className="grow" />
        <small>V1.0</small>
      </button>
    </aside>
  )
}
export function App() {
  useSyncExternalStore(studio.subscribe, studio.snapshot)
  const p = studio.project,
    s = studio.scene,
    id = p.active
  const [panel, switchTo] = useState('preview'),
    [dialog, open] = useState(''),
    [toast, notify] = useState('')
  const view = useMemo<View>(
    () => ({ scroll: 0, zoom: null, speed: 1, inPlayback: false, stop: () => {} }),
    [],
  )
  const list = useMemo(() => layout(id, s, library), [id, s])
  const close = () => open('')
  const decoding = useDecoding()
  const issue = studio.status === conflict || studio.status === memory
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(''), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase()
        if (key === 'z' || key === 'y') {
          e.preventDefault()
          studio.travel(key === 'z' && !e.shiftKey)
        }
        if (key === 's') {
          e.preventDefault()
          notify('备份包含文字和头像，请妥善保管。')
          saveJSON().catch((e) => notify(errorText(e)))
        }
      }
    }
    function unload(e: BeforeUnloadEvent) {
      if (studio.status !== saved) {
        void studio.flush()
        e.preventDefault()
        e.returnValue = true
      }
    }
    const save = () => {
      if (document.hidden) void studio.flush()
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('visibilitychange', save)
    document.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('visibilitychange', save)
      document.removeEventListener('keydown', keys)
    }
  }, [])
  useEffect(() => {
    if (!dialog && !document.querySelector('dialog[open]'))
      library.collect([p, ...studio.undo, ...studio.redo])
  }, [p, dialog])
  return (
    <div className="app" data-panel={panel}>
      <header>
        <div className="brand">
          <img src={brand} alt="" />
          {app.name}
        </div>
        <i />
        <button className="rename" title="重命名项目" onClick={() => open('rename')}>
          <span>{p.name}</span>
          <Pencil />
        </button>
        <span className="saved" role="status">
          {studio.status === saved && <CloudCheck />}
          {studio.status}
        </span>
        <div className="grow" />
        <div className="actions row">
          <Tool name="撤销" disabled={!studio.undo.length} onClick={() => studio.travel(true)}>
            <Undo2 />
          </Tool>
          <Tool name="重做" disabled={!studio.redo.length} onClick={() => studio.travel(false)}>
            <Redo2 />
          </Tool>
          <i />
          <button className="btn project" onClick={() => open('project')}>
            项目
            <ChevronDown />
          </button>
          <button
            className="btn primary"
            aria-label="导出作品"
            disabled={decoding}
            title={decoding ? '正在读取图片' : '导出作品'}
            onClick={() => {
              if (view.inPlayback) view.stop()
              open('export')
            }}
          >
            <Download />
            <span>
              导出<span className="wide">作品</span>
            </span>
          </button>
        </div>
      </header>
      <Navigation
        active={id}
        profiles={() => open('profiles')}
        help={() => open('help')}
        select={async (key) => {
          if (key !== id) await studio.select(key)
          switchTo('editor')
        }}
      />
      <Editor scene={s} key={p.projectId + id} />
      <Preview list={list} view={view} />
      <nav>
        {[
          ['templates', '模板', LayoutGrid],
          ['editor', '编辑', Pencil],
          ['preview', '预览', Smartphone],
        ].map(([key, title, Icon]) => (
          <button key={String(key)} aria-pressed={panel === key} onClick={() => switchTo(String(key))}>
            <Icon />
            {String(title)}
          </button>
        ))}
      </nav>
      {issue && (
        <div className="warning" role="alert">
          {studio.status === conflict
            ? '其他标签页已更新项目，修改未保存。'
            : '仅本次会话，存储空间不足或无法写入。'}
          {studio.status === conflict && (
            <button
              className="link"
              onClick={() => studio.switchProject(p, true, true).catch((e) => notify(errorText(e)))}
            >
              加载新版本
            </button>
          )}
          <button className="link" onClick={() => open('copy')}>
            另存副本
          </button>
          <button className="link" onClick={() => open('project')}>
            备份
          </button>
        </div>
      )}
      {!!toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {dialog === 'profiles' && <Profiles close={close} />}
      {dialog === 'export' && <Export list={list} view={view} close={close} />}
      {['project', 'rename', 'copy'].includes(dialog) && (
        <Projects
          initial={dialog === 'rename' ? '重命名项目' : dialog === 'copy' ? '另存副本' : ''}
          close={close}
        />
      )}
      {dialog === 'help' && (
        <Modal title="使用帮助" close={close}>
          <h3>编辑模拟场景</h3>
          <p>
            选择模板，点消息编辑内容。拖动左侧手柄排序，或用右侧更多菜单移动、复制和删除。点击对话名称旁的成员图标可以改头像，微信添加第三人后转为群聊。
          </p>
          <p>
            在「预置用户」中保存名称、备注和头像。内容编辑顶部可直接选用。要更换自己或特定群成员，请打开成员面板，点对应行的用户图标。已有场景保留选用时的资料。
          </p>
          <p>批量导入时，每行填写「时间 角色名：文本」，时间可以省略。脚本和消息使用北京时间。</p>
          <p>在手机预览里滚动或使用方向键查看长内容。所有操作仅在本地模拟。导出时保留底部标识。</p>
          <p>
            在输入框外使用 Ctrl / ⌘ + Z 撤销，按住 Shift 重做，Ctrl / ⌘ + S
            下载项目备份。清除站点数据前请备份。
          </p>
        </Modal>
      )}
    </div>
  )
}
