import { zipSync, strToU8 } from 'fflate'
import { app, checkRelations, type Project } from '../domain/model'
import { library, digest, hash } from '../storage/assets'
import { record } from '../storage/db'
import type { Layout } from '../render/layout'
import { fontFamily } from '../render/drawing'
import { pages, probe } from '../render/pages'
import { png } from './png'
import { extension, video, type Codec } from './video'
import { timeline } from '../render/timeline'

export function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[.\s]+$/, '') || app.name
}
export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.append(a)
    a.click()
    a.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
export type Format = 'screen' | 'long' | 'video'
type Options = { mode: Format; scale: number; scroll: number; codec: Codec; speed: number }
export function availableFont() {
  const c = document.createElement('canvas').getContext('2d')!
  const width = (family: string) => {
    c.font = '24px ' + family
    return c.measureText('模拟场景 Aa 123').width
  }
  return fontFamily
    .split(',')
    .slice(0, -1)
    .find((f) => width(f + ',monospace') !== width('monospace'))
}
export async function generate(
  project: Project,
  list: Layout,
  params: Options,
  signal: AbortSignal,
  update: (stage: string, percent: number) => void,
) {
  const { mode, scale, scroll, codec, speed } = params,
    { id, s, w, h } = list.t
  update('检查中', 0)
  await document.fonts.ready
  checkRelations(project)
  library.require(project)
  if (!list.flow.blocks.length) throw Error('请先添加内容')
  const theme = s.dark ? 'dark' : 'light'
  const prefix = [safeName(project.name), id, s.device, theme, scale + 'x'].join('_')
  const manifest = {
    synthetic: true,
    projectId: project.projectId,
    revision: project.revision,
    templateId: id,
    templateVersion: s.templateVersion,
    device: s.device,
    theme,
    scale,
    scrollAnchor: mode === 'screen' ? scroll : 0,
    renderVersion: app.render,
    font: fontFamily,
    preferredFont: availableFont() ?? '系统回退',
    mode,
    contentSha256: hash(strToU8(JSON.stringify(s))),
    createdAt: new Date().toISOString(),
    outputSha256: '',
    pages: [] as {
      index: number
      file: string
      sha256: string
      width: number
      height: number
      start: number
      end: number
    }[],
    ...(mode === 'video' && s.type === 'chat'
      ? { fps: 30, speed, codec, durationMs: timeline(s).duration / speed }
      : {}),
  }
  let file: Blob, name: string
  const json = () => new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' })
  signal.throwIfAborted()
  if (mode === 'video') {
    update('编码中', 0)
    file = await video(list, scale, speed, codec, signal, (p) => update('编码中', p))
    name = prefix + '_01.' + extension(codec)
  } else {
    let edge = 8192
    let cuts = mode === 'long' ? pages(list, scale) : [undefined]
    while (!probe(w * scale, Math.max(...cuts.map((p) => p?.height ?? h)) * scale)) {
      if (mode === 'screen' || edge <= 2048) throw Error('画布分配失败，请减小倍率')
      edge = Math.floor(edge / 2)
      cuts = pages(list, scale, edge)
    }
    const entries: Record<string, Uint8Array> = {}
    const frame = { visible: list.flow.blocks.length, scroll }
    let single: Blob | undefined
    for (const [i, cut] of cuts.entries()) {
      update('渲染中', Math.floor((i * 98) / cuts.length))
      await new Promise((r) => setTimeout(r, 0))
      signal.throwIfAborted()
      const blob = await png(list, scale, frame, cut)
      signal.throwIfAborted()
      if (cuts.length === 1) {
        single = blob
        break
      }
      const path = 'page_' + String(i + 1).padStart(3, '0') + '.png'
      entries[path] = new Uint8Array(await blob.arrayBuffer())
      manifest.pages.push({
        index: i + 1,
        file: path,
        width: w * scale,
        height: cut!.height * scale,
        sha256: hash(entries[path]),
        start: cut!.start,
        end: cut!.end,
      })
    }
    update('编码中', 99)
    signal.throwIfAborted()
    if (single) {
      file = single
      name = prefix + '_01.png'
    } else {
      // The internal manifest authenticates its PNG entries. Only the sidecar can hash the final ZIP.
      entries['manifest.json'] = strToU8(JSON.stringify({ ...manifest, outputSha256: undefined }, null, 2))
      file = new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type: 'application/zip' })
      name = prefix + '_01.zip'
    }
  }
  signal.throwIfAborted()
  manifest.outputSha256 = await digest(file)
  signal.throwIfAborted()
  const logged = await record(manifest).then(
    () => true,
    () => false,
  )
  return { file, name, manifest: json(), logged }
}
