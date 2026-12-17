import { app, assetRefs, backupSchema, checkRelations, parse, uid, type Project } from '../domain/model'
import { migratePrototypeV1 } from '../domain/migration'
import { library, mib, dataBlob, fromUri } from './assets'
const limit = 50 * mib
function checkSize(size: number) {
  if (size > limit) throw Error('项目超过 50 MiB，请压缩素材')
}
const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(Error('读取素材失败'))
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
export async function backup(p: Project) {
  library.require(p)
  const assets: Record<string, unknown> = {}
  let size = new Blob([JSON.stringify(p)]).size
  for (const id of assetRefs(p).keys()) {
    const { blob, image } = library.items.get(id)!
    size += 4 * Math.ceil(blob.size / 3)
    checkSize(size)
    assets[id] = { mime: blob.type, width: image.width, height: image.height, dataBase64: await base64(blob) }
  }
  const file = new Blob([JSON.stringify({ ...p, assets })], { type: 'application/json' })
  checkSize(file.size)
  return file
}
export async function readBackup(file: Blob, warn: (s: string) => void) {
  checkSize(file.size)
  let data
  try {
    data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''), (key, value) => {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error()
      return value
    })
  } catch {
    throw Error('JSON 无效或包含危险字段')
  }
  if (data?.version === 1)
    return migratePrototypeV1(data, library.art, (src) => library.add(fromUri(src)), warn)
  if (data?.version !== 2) throw Error('version · 不支持的项目版本，请升级应用')
  const { assets, ...p } = parse(backupSchema, data)
  checkRelations(p)
  const refs = assetRefs(p)
  for (const [id, path] of refs) {
    const item = assets[id]
    if (!item) throw Error(path + ' · 未找到素材')
    try {
      await library.restore(id, dataBlob(item.dataBase64, item.mime), item.width, item.height)
    } catch {
      throw Error('assets.' + id + ' · 图片、尺寸或散列无效')
    }
  }
  if (refs.size !== Object.keys(assets).length) throw Error('assets · 存在未引用素材')
  return copyOf(p, p.name)
}
export function copyOf(p: Project, name: string): Project {
  const now = new Date().toISOString()
  return {
    ...p,
    name,
    projectId: uid(),
    revision: 0,
    appVersion: app.version,
    createdAt: now,
    updatedAt: now,
  }
}
