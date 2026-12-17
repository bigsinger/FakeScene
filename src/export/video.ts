import {
  Output,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  canEncodeVideo,
} from 'mediabunny'
import { draw, type Layout } from '../render/layout'
import { frameAt, timeline } from '../render/timeline'

export type Codec = 'avc' | 'vp8' | 'recorder'
export const extension = (codec: Codec) => (codec === 'avc' ? 'mp4' : 'webm')
const mime = 'video/webm;codecs=vp8'
export async function codecs(width: number, height: number) {
  const supported: Codec[] = []
  if (typeof VideoEncoder !== 'undefined') {
    for (const codec of ['avc', 'vp8'] as const) {
      if (await canEncodeVideo(codec, { width, height, frameRate: 30, bitrate: 4000000 }).catch(() => false))
        supported.push(codec)
    }
  }
  if (
    !supported.includes('vp8') &&
    typeof MediaRecorder !== 'undefined' &&
    MediaRecorder.isTypeSupported(mime) &&
    'captureStream' in HTMLCanvasElement.prototype
  )
    supported.push('recorder')
  return supported
}
type Render = (ms: number) => void
async function realtime(canvas: HTMLCanvasElement, duration: number, render: Render, signal: AbortSignal) {
  const stream = canvas.captureStream(30)
  try {
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 })
    const parts: Blob[] = []
    return await new Promise<Blob>((resolve, reject) => {
      let timer = 0
      function finish() {
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        if (recorder.state !== 'inactive') recorder.stop()
        if (signal.aborted) reject(signal.reason)
      }
      recorder.ondataavailable = (e) => parts.push(e.data)
      recorder.onstop = () => resolve(new Blob(parts, { type: 'video/webm' }))
      recorder.onerror = () => {
        finish()
        reject(Error('录制失败，请重试'))
      }
      signal.addEventListener('abort', finish, { once: true })
      recorder.start()
      const start = performance.now()
      function tick() {
        const t = performance.now() - start
        if (t >= duration) {
          finish()
          return
        }
        render(t)
        timer = window.setTimeout(tick, 1000 / 30)
      }
      tick()
    })
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
}
export async function video(
  list: Layout,
  scale: number,
  speed: number,
  codec: Codec,
  signal: AbortSignal,
  progress: (v: number) => void,
) {
  if (list.t.s.type !== 'chat') throw Error('仅对话支持视频')
  const schedule = timeline(list.t.s),
    duration = schedule.duration / speed
  if (duration > 60000) throw Error('超过 60 秒，请提高播放速度或拆分剧本')
  const canvas = document.createElement('canvas')
  const render = (ms: number) => {
    draw(canvas, list, scale, frameAt(ms * speed, list, schedule))
    progress(Math.floor((ms / duration) * 98))
  }
  render(0)
  let blob: Blob
  if (codec === 'recorder') blob = await realtime(canvas, duration, render, signal)
  else {
    const output = new Output({
      target: new BufferTarget(),
      format: codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    })
    const source = new CanvasSource(canvas, { codec, bitrate: 4_000_000 })
    output.addVideoTrack(source, { frameRate: 30 })
    try {
      await output.start()
      for (let i = 0; i < Math.ceil((duration * 30) / 1000); i++) {
        signal.throwIfAborted()
        render((i * 1000) / 30)
        await source.add(i / 30, 1 / 30)
        if (i % 6 === 0) await new Promise((r) => setTimeout(r, 0))
      }
      signal.throwIfAborted()
      source.close()
      await output.finalize()
      blob = new Blob([output.target.buffer!], { type: 'video/' + extension(codec) })
    } catch (e) {
      await output.cancel().catch(() => {})
      throw e
    } finally {
      canvas.width = 0
    }
  }
  signal.throwIfAborted()
  const el = document.createElement('video'),
    url = URL.createObjectURL(blob)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('视频解码超时')), 10000)
      const fail = () => {
        clearTimeout(timer)
        reject(Error('视频解码失败，请更换格式'))
      }
      signal.addEventListener('abort', fail, { once: true })
      el.onloadeddata = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', fail)
        resolve()
      }
      el.onerror = fail
      el.muted = true
      el.preload = 'auto'
      el.src = url
    })
    if (el.videoWidth !== list.t.w * scale || el.videoHeight !== list.t.h * scale) throw Error('视频尺寸不符')
    if (codec !== 'recorder' && Math.abs(el.duration - duration / 1000) > 0.035) throw Error('视频时长不符')
    return blob
  } finally {
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(url)
  }
}
