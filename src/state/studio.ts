import {
  app,
  checkRelations,
  current,
  parse,
  projectSchema,
  type Id,
  type Project,
  type Scene,
} from '../domain/model'
import { fresh, initial } from '../domain/migration'
import { Conflict, listProjects, loadProject, persist, deleteProject } from '../storage/db'
import { library } from '../storage/assets'
import { copyOf } from '../storage/backup'

export const saved = '已保存到本地',
  memory = '仅本次会话',
  conflict = '版本冲突'
export type Edit = (s: Scene, p: Project) => void
const pref = 'fakescene.last'
export class Studio {
  project!: Project
  undo: Project[] = []
  redo: Project[] = []
  status = '等待保存'
  private previousKey = ''
  private time = 0
  private expected = -1
  private timer?: number
  private queue = Promise.resolve()
  private listeners = new Set<() => void>()
  private version = 0
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  snapshot = () => this.version
  private notify() {
    this.version++
    this.listeners.forEach((fn) => fn())
  }
  async start() {
    await library.setup()
    try {
      const projects = await listProjects()
      if (projects.length) {
        const last = localStorage.getItem(pref)
        return this.open(
          await loadProject(projects.find((v) => v.projectId === last)?.projectId ?? projects[0].projectId),
          true,
        )
      }
    } catch {
      this.open(await fresh(library.art), false)
      this.status = memory
      clearTimeout(this.timer)
      return
    }
    this.open(await fresh(library.art), false)
  }
  private open(p: Project, persisted: boolean) {
    clearTimeout(this.timer)
    this.undo = []
    this.redo = []
    this.endMerge()
    this.project = p
    this.expected = persisted ? p.revision : -1
    this.status = persisted ? saved : '等待保存'
    library.collect([p])
    if (persisted) {
      try {
        localStorage.setItem(pref, p.projectId)
      } catch {}
    } else this.schedule()
    this.notify()
  }
  get scene() {
    return current(this.project)
  }
  endMerge = () => {
    this.previousKey = ''
  }
  change = (edit: Edit, key = '') => {
    const next = structuredClone(this.project)
    edit(current(next), next)
    checkRelations(parse(projectSchema, next))
    const now = Date.now()
    if (!key || this.previousKey !== key || now - this.time > 500) {
      this.undo.push(this.project)
      if (this.undo.length > 50) this.undo.shift()
    }
    this.previousKey = key
    this.time = now
    this.redo = []
    this.commit(next)
  }
  private commit(next: Project) {
    this.project = {
      ...next,
      revision: this.project.revision + 1,
      updatedAt: new Date().toISOString(),
      appVersion: app.version,
    }
    if (this.status !== conflict) this.schedule()
    this.notify()
  }
  travel(back: boolean) {
    const from = back ? this.undo : this.redo,
      to = back ? this.redo : this.undo
    const next = from.pop()
    if (next) {
      this.endMerge()
      to.push(this.project)
      this.commit({ ...next, active: next.scenes[this.project.active] ? this.project.active : next.active })
    }
  }
  async select(id: Id, reset = false) {
    const p = this.project
    const scene = (!reset && p.scenes[id]) || (await initial(id, library.art))
    if (this.project !== p) return
    if (reset) {
      this.change((_, v) => {
        v.scenes[id] = scene
      })
      return
    }
    this.endMerge()
    if (!p.scenes[id]) {
      for (const entry of [...this.undo, ...this.redo]) entry.scenes[id] ??= scene
    }
    this.commit({ ...p, active: id, scenes: { ...p.scenes, [id]: scene } })
  }
  private schedule() {
    if (this.status !== memory) this.status = '等待保存'
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => void this.flush(), 500)
  }
  async flush() {
    clearTimeout(this.timer)
    this.queue = this.queue.then(async () => {
      if (this.status === saved || this.status === conflict) return
      const p = this.project
      try {
        await persist(p, this.expected, [...this.undo, ...this.redo])
        this.expected = p.revision
        try {
          localStorage.setItem(pref, p.projectId)
        } catch {}
        if (p === this.project) this.status = saved
      } catch (e) {
        this.status = e instanceof Conflict ? conflict : memory
      }
      this.notify()
    })
    await this.queue
  }
  async switchProject(target: Project, stored = false, force = false) {
    await this.flush()
    if (!force && this.status !== saved) throw Error('当前修改未保存，请先另存副本或下载备份')
    this.open(stored ? await loadProject(target.projectId) : target, stored)
    if (!stored) await this.flush()
  }
  async copy(name: string) {
    await this.switchProject(copyOf(this.project, name), false, true)
  }
  async remove(target: Project) {
    await this.flush()
    if (this.status !== saved) throw Error('请先处理未保存的修改')
    await deleteProject(target)
    if (target.projectId === this.project.projectId) {
      const [next] = await listProjects()
      this.open(next ? await loadProject(next.projectId) : await fresh(library.art), !!next)
    }
  }
}
export const studio = new Studio()
