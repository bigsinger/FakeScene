import { openDB, type DBSchema } from 'idb'
import { createProfile, validateProfile, type Profile } from '../domain/profiles'
import { library } from './assets'

interface Directory extends DBSchema {
  users: { key: string; value: Profile; indexes: { avatar: string } }
  avatars: { key: string; value: Blob }
}
let connection: ReturnType<typeof openDB<Directory>> | undefined
// Keep unused profiles outside project backup, deletion and asset garbage collection.
function open() {
  return (connection ??= openDB<Directory>('fakescene-profiles', 1, {
    upgrade(db) {
      const users = db.createObjectStore('users', { keyPath: 'id' })
      users.createIndex('avatar', 'avatarAssetId')
      const avatars = db.createObjectStore('avatars')
      const { peer, me } = library.art
      for (const p of [
        createProfile('林小满', '露营发起人', peer),
        createProfile('江远', '摄影爱好者', me),
        createProfile('小程', '周末露营群成员'),
      ]) {
        void users.add(validateProfile(p))
        if (p.avatarAssetId) void avatars.put(library.items.get(p.avatarAssetId)!.blob, p.avatarAssetId)
      }
    },
  }).catch((e) => {
    connection = undefined
    throw e
  }))
}
export async function listProfiles() {
  const db = await open()
  const users = await db.getAll('users')
  return users.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}
export async function avatarBlob(id: string) {
  const image = library.items.get(id)?.blob ?? (await (await open()).get('avatars', id))
  if (!image) throw Error('头像无法读取，请重新上传')
  return image
}
export async function loadAvatar(profile: Profile) {
  const id = profile.avatarAssetId
  if (id && !library.items.has(id)) await library.restore(id, await avatarBlob(id))
}
export async function writeProfile(draft: Profile, remove = false) {
  const next = remove ? null : validateProfile(draft)
  const tx = (await open()).transaction(['users', 'avatars'], 'readwrite')
  const users = tx.objectStore('users'),
    images = tx.objectStore('avatars')
  try {
    const old = await users.get(draft.id)
    if ((old?.revision ?? 0) !== draft.revision)
      throw Error('这位用户已在其他页面更改，请重新打开预置用户列表。')
    if (next) {
      const id = next.avatarAssetId
      if (id && !(await images.getKey(id))) {
        const blob = library.items.get(id)?.blob
        if (!blob) throw Error('请重新选择头像')
        await images.put(blob, id)
      }
      await users.put(next)
    } else await users.delete(draft.id)
    const previous = old?.avatarAssetId
    if (previous && previous !== next?.avatarAssetId && !(await users.index('avatar').count(previous)))
      await images.delete(previous)
    await tx.done
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    await tx.done.catch(() => {})
    if (e instanceof DOMException) throw Error('无法保存用户，请检查浏览器存储空间。')
    throw e
  }
}
