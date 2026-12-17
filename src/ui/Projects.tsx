import { useEffect, useState } from 'react'
import { Copy, Download, FilePlus2, FolderOpen, RotateCcw, Trash2, Upload } from 'lucide-react'
import { templates, type Project } from '../domain/model'
import { fresh } from '../domain/migration'
import { library } from '../storage/assets'
import { listProjects } from '../storage/db'
import { backup, readBackup } from '../storage/backup'
import { saved, studio } from '../state/studio'
import { download, safeName } from '../export/files'
import { Modal, Field, Tool, errorText, type Close } from './common'

export async function saveJSON() {
  const p = studio.project
  download(await backup(p), safeName(p.name) + '.json')
}
export function Projects({ close, initial }: { initial: string } & Close) {
  const p = studio.project
  const [list, update] = useState<Project[]>([])
  const [error, fail] = useState(''),
    [busy, working] = useState(false)
  const [action, set] = useState(initial),
    [value, write] = useState(p.name),
    [target, select] = useState(p)
  const [imported, load] = useState<Project>()
  const [warnings, warn] = useState<string[]>([])
  useEffect(() => {
    studio
      .flush()
      .then(listProjects)
      .then(update)
      .catch(() => fail('无法读取本地项目，仍可下载备份。'))
  }, [])
  async function run(fn: () => Promise<unknown>, exit = true) {
    working(true)
    fail('')
    try {
      await fn()
      if (exit) close()
    } catch (e) {
      fail(errorText(e))
    } finally {
      working(false)
    }
  }
  function command(name: string) {
    set(name)
    write(name === '新建项目' ? '新项目' : name === '重命名项目' ? p.name : p.name.slice(0, 55) + ' 副本')
    fail('')
  }
  const remove = action === '删除项目',
    reset = action === '重置模板',
    restore = action === '导入项目'
  async function confirm() {
    if (remove) await studio.remove(target)
    else if (reset) await studio.select(p.active, true)
    else if (restore && imported) await studio.switchProject(imported)
    else {
      const name = value.trim()
      if (!name || Array.from(name).length > 60) throw Error('项目名需 1–60 字')
      if (action === '重命名项目') studio.change((_, p) => (p.name = name))
      else if (action === '新建项目') await studio.switchProject({ ...(await fresh(library.art)), name })
      else await studio.copy(name)
    }
  }
  return (
    <Modal
      title={action || '项目管理'}
      close={close}
      footer={
        action && (
          <>
            <button className="btn" onClick={() => set('')}>
              返回
            </button>
            <button className="btn primary" disabled={busy} onClick={() => run(confirm)}>
              {remove ? '确认删除' : restore ? '导入为新项目' : '确认'}
            </button>
          </>
        )
      }
    >
      <fieldset disabled={busy}>
        {action ? (
          remove ? (
            <p>确认删除本地项目「{target.name}」？此操作无法撤销。</p>
          ) : reset ? (
            <p>将「{templates[p.active].label}」恢复为示例，其他场景不受影响。</p>
          ) : restore ? (
            <>
              <p>
                将「{imported?.name}」的 {Object.keys(imported!.scenes).length} 个场景导入为新项目。
              </p>
              {!!warnings.length && <p className="notice">{warnings.join('\n')}</p>}
            </>
          ) : (
            <Field label="项目名称" value={value} set={write} />
          )
        ) : (
          <>
            <h3>{p.name}</h3>
            <p className="sub">
              {studio.status} · 修订 {p.revision}
            </p>
            <div className="two options">
              <button className="btn" onClick={() => command('新建项目')}>
                <FilePlus2 />
                新建项目
              </button>
              <button className="btn" onClick={() => command('重命名项目')}>
                重命名项目
              </button>
              <button className="btn" onClick={() => command('另存副本')}>
                <Copy />
                另存副本
              </button>
              <button className="btn" onClick={() => command('重置模板')}>
                <RotateCcw />
                重置模板
              </button>
              <button className="btn" onClick={() => document.getElementById('import')?.click()}>
                <Upload />
                导入项目 JSON
              </button>
              <input
                id="import"
                hidden
                type="file"
                aria-label="选择项目文件"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  e.target.value = ''
                  void run(async () => {
                    const warnings: string[] = []
                    const project = await readBackup(file, (t) => warnings.push(t))
                    load(project)
                    warn(warnings)
                    command('导入项目')
                  }, false)
                }}
              />
              <button className="btn" onClick={() => run(saveJSON, false)}>
                <Download />
                下载项目 JSON
              </button>
            </div>
            <p className="note">备份包含文字和头像，请妥善保管。清除站点数据会删除本地项目。</p>
            <h3>本地项目</h3>
            {list.map((item) => (
              <div className="row project-row" key={item.projectId}>
                <button
                  disabled={item.projectId === p.projectId}
                  onClick={() => run(() => studio.switchProject(item, true))}
                >
                  <FolderOpen />
                  <span>{item.name}</span>
                </button>
                <small>{item.projectId === p.projectId ? '当前项目' : templates[item.active].label}</small>
                <Tool
                  name={'复制项目 ' + item.name}
                  disabled={studio.status !== saved}
                  onClick={() =>
                    run(async () => {
                      await studio.switchProject(item, true)
                      await studio.copy(item.name.slice(0, 55) + ' 副本')
                    })
                  }
                >
                  <Copy />
                </Tool>
                <Tool
                  name={'删除项目 ' + item.name}
                  onClick={() => {
                    select(item)
                    command('删除项目')
                  }}
                >
                  <Trash2 />
                </Tool>
              </div>
            ))}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
