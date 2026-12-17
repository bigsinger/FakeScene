import { openDB, type DBSchema } from 'idb'
import { assetRefs, checkRelations, parse, projectSchema, type Project } from '../domain/model'
import { library } from './assets'
interface Store extends DBSchema {
  projects: { key: string; value: Project }
  assets: { key: string; value: Blob }
  exports: { key: string; value: { projectId: string; createdAt: string } }
}
let db: ReturnType<typeof openDB<Store>> | undefined
const open = () =>
  (db ??= openDB<Store>('fakescene', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'projectId' })
      db.createObjectStore('assets')
      db.createObjectStore('exports')
    },
  }))
export class Conflict extends Error {}
export const listProjects = async () =>
  (await (await open()).getAll('projects')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
export async function loadProject(id: string) {
  const db = await open()
  const p = checkRelations(parse(projectSchema, await db.get('projects', id)))
  for (const key of assetRefs(p).keys()) {
    if (library.items.has(key)) continue
    const blob = await db.get('assets', key)
    if (!blob) throw Error('本地素材缺失')
    await library.restore(key, blob)
  }
  return p
}
export async function persist(p: Project, expected: number, history: Project[]) {
  library.require(p)
  const tx = (await open()).transaction(['projects', 'assets'], 'readwrite')
  const projects = tx.objectStore('projects'),
    assets = tx.objectStore('assets')
  const old = await projects.get(p.projectId)
  if ((old?.revision ?? -1) !== expected) throw new Conflict()
  const keys = new Set(await assets.getAllKeys())
  const used = new Set<string>()
  const existing = await projects.getAll()
  for (const item of [p, ...existing.filter((v) => v.projectId !== p.projectId), ...history]) {
    for (const key of assetRefs(item).keys()) used.add(key)
  }
  try {
    const requests: Promise<unknown>[] = [projects.put(p)]
    for (const key of used)
      if (!keys.has(key) && library.items.has(key))
        requests.push(assets.put(library.items.get(key)!.blob, key))
    for (const key of keys) if (!used.has(key)) requests.push(assets.delete(key))
    await Promise.all([...requests, tx.done])
  } catch (error) {
    try {
      tx.abort()
    } catch {}
    await tx.done.catch(() => {})
    throw error
  }
}
export async function deleteProject(target: Project) {
  const tx = (await open()).transaction(['projects', 'assets', 'exports'], 'readwrite')
  const projects = tx.objectStore('projects'),
    assets = tx.objectStore('assets')
  if ((await projects.get(target.projectId))?.revision !== target.revision)
    throw new Conflict('项目版本已更新，请重新打开项目列表')
  await projects.delete(target.projectId)
  const used = new Set((await projects.getAll()).flatMap((v) => [...assetRefs(v).keys()]))
  for (const key of await assets.getAllKeys()) if (!used.has(key)) await assets.delete(key)
  const records = tx.objectStore('exports')
  for (const k of await records.getAllKeys())
    if (k.startsWith(target.projectId + '/')) await records.delete(k)
  await tx.done
}
export async function record(manifest: { projectId: string; createdAt: string }) {
  await (await open()).put('exports', manifest, manifest.projectId + '/' + manifest.createdAt)
}
