import { parse, plain, roleName, uid, peer, type Scene, type Chat } from './model'

export interface Profile {
  id: string
  name: string
  remark: string
  avatarAssetId: string | null
  revision: number
}
export type Identity = Pick<Profile, 'name' | 'avatarAssetId'>
export function createProfile(name = '', remark = '', avatarAssetId: string | null = null): Profile {
  return { id: uid(), name, remark, avatarAssetId, revision: 0 }
}
export function validateProfile(draft: Profile): Profile {
  const name = parse(roleName, draft.name.trim(), '名称')
  const remark = parse(plain(200, false), draft.remark.trim(), '备注')
  return { ...draft, name, remark, revision: draft.revision + 1 }
}

// Scenes own a snapshot. Profile metadata and changes never leak into saved projects.
export function assignMember(people: Chat['people'], identity: Identity, memberId?: string) {
  const { name, avatarAssetId } = identity
  if (people.some((p) => p.id !== memberId && p.name === name))
    throw Error('场景中已有同名成员，请选择其他用户或先修改成员昵称。')
  if (memberId !== undefined) {
    const target = people.find((p) => p.id === memberId)
    if (!target) throw Error('成员不存在，请重新选择')
    Object.assign(target, { name, avatarAssetId })
  } else {
    if (people.length >= 30) throw Error('群聊最多 30 人')
    people.push({ id: uid(), name, avatarAssetId, isSelf: false })
  }
}
export function applyProfile(scene: Scene, profile: Identity) {
  if (scene.type === 'chat') {
    const single = scene.people.length === 2
    assignMember(scene.people, profile, single ? peer(scene).id : undefined)
    if (single) scene.title = profile.name
  } else {
    scene.title = profile.name
    scene.avatar = profile.avatarAssetId
  }
}
