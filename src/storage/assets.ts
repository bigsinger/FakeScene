import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import camp from '../art/camp.jpg'
import faces from '../art/faces.jpg'
import { assetRefs, type Project } from '../domain/model'
import type { Defaults } from '../domain/migration'

export const hash = (bytes: Uint8Array) => bytesToHex(sha256(bytes))
export const digest = async (file: Blob) => hash(new Uint8Array(await file.arrayBuffer()))
export const mib = 1024 * 1024
export const encode = (canvas: HTMLCanvasElement, mime = 'image/png') =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('无法编码图片，请减小尺寸重试'))),
      mime,
      0.94,
    ),
  )
export function dataBlob(data: string, type: string) {
  if (data.length > 11184812) throw Error('图片超过 8 MiB')
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })
}
export function fromUri(uri: string) {
  const [head, data] = uri.split(',')
  return dataBlob(data, head.slice(5, -7))
}
export async function decode(file: Blob) {
  if (file.size > 8 * mib) throw Error('图片超过 8 MiB')
  const h = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const is = (...bytes: number[]) => bytes.every((v, i) => v === h[i])
  const type = is(137, 80, 78, 71, 13, 10, 26, 10)
    ? 'image/png'
    : is(255, 216, 255)
      ? 'image/jpeg'
      : is(82, 73, 70, 70) && String.fromCharCode(...h.slice(8)) === 'WEBP'
        ? 'image/webp'
        : ''
  if (!type || (file.type && file.type !== type)) throw Error('请选择真实的 PNG、JPEG 或 WebP 图片')
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw Error('图片已损坏，无法解码')
  })
  if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 16_000_000) {
    bitmap.close()
    throw Error('图片超过 1600 万像素')
  }
  return bitmap
}
type Asset = { blob: Blob; image: ImageBitmap; url: string }
export class Library {
  items = new Map<string, Asset>()
  art!: Defaults
  async setup() {
    const [scene, pair] = await Promise.all(
      [camp, faces].map(async (url) => (url.startsWith('data:') ? fromUri(url) : (await fetch(url)).blob())),
    )
    this.art = { camp: await this.add(scene), peer: await this.add(pair, 0), me: await this.add(pair, 1) }
  }
  async add(file: Blob, side?: number) {
    const pic = await decode(file)
    const canvas = document.createElement('canvas')
    const w = side === undefined ? pic.width : pic.width / 2,
      h = pic.height,
      r = Math.min(1, 2048 / Math.max(w, h))
    canvas.width = Math.max(1, Math.round(w * r))
    canvas.height = Math.max(1, Math.round(h * r))
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(pic, (side ?? 0) * w, 0, w, h, 0, 0, canvas.width, canvas.height)
    pic.close()
    const blob = await encode(canvas, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp')
    const id = await digest(blob)
    await this.restore(id, blob, canvas.width, canvas.height)
    return id
  }
  async restore(id: string, blob: Blob, width?: number, height?: number) {
    if ((await digest(blob)) !== id) throw Error('素材散列不符')
    const saved = this.items.get(id),
      image = saved?.image ?? (await decode(blob))
    if (
      (width !== undefined && (width !== image.width || height !== image.height)) ||
      Math.max(image.width, image.height) > 2048 ||
      (saved && saved.blob.type !== blob.type)
    ) {
      if (!saved) image.close()
      throw Error('素材尺寸或格式不符')
    }
    if (!saved) this.items.set(id, { blob, image, url: URL.createObjectURL(blob) })
  }
  require(p: Project) {
    for (const [id, path] of assetRefs(p))
      if (!this.items.has(id)) throw Error(path + ' · 素材缺失，请替换后重试')
  }
  collect(projects: Project[]) {
    const keep = new Set([...Object.values(this.art), ...projects.flatMap((p) => [...assetRefs(p).keys()])])
    for (const [id, a] of this.items)
      if (!keep.has(id)) {
        URL.revokeObjectURL(a.url)
        a.image.close()
        this.items.delete(id)
      }
  }
}
export const library = new Library()
