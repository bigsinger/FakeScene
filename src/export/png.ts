import { draw, type Frame, type Layout, type Page } from '../render/layout'
import { encode } from '../storage/assets'
export async function png(list: Layout, scale: number, frame: Frame, page?: Page) {
  const canvas = document.createElement('canvas')
  const y = draw(canvas, list, scale, frame, page)
  const blob = await encode(canvas)
  const signature = new DataView(await blob.slice(0, 8).arrayBuffer())
  if (signature.getUint32(0) !== 0x89504e47 || signature.getUint32(4) !== 0x0d0a1a0a)
    throw Error('PNG 编码失败')
  const image = await createImageBitmap(blob)
  try {
    if (image.width !== canvas.width || image.height !== canvas.height) throw Error('PNG 尺寸不符')
    const probe = document.createElement('canvas')
    probe.width = 130 * scale
    probe.height = 22 * scale
    const ctx = probe.getContext('2d')!
    ctx.drawImage(image, (probe.width - image.width) / 2, -y * scale)
    const pixels = new Uint32Array(ctx.getImageData(0, 0, probe.width, probe.height).data.buffer)
    if (new Set(pixels).size < 4) throw Error('画面空白或标识缺失，请减小倍率')
    return blob
  } finally {
    image.close()
    canvas.width = 0
  }
}
