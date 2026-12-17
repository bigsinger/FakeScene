import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { studio } from '../state/studio'
import { templates } from '../domain/model'
import { pages } from '../render/pages'
import { timeline } from '../render/timeline'
import { draw, type Layout } from '../render/layout'
import { codecs, extension, type Codec } from '../export/video'
import { download, generate, availableFont, type Format } from '../export/files'
import type { View } from './Preview'
import { Modal, Select, errorText, type Close } from './common'

export function Export({ list, view, close }: { list: Layout; view: View } & Close) {
  const { t } = list,
    { id, w, h, s } = t
  const [mode, set] = useState<Format>('screen'),
    [scale, resize] = useState(2),
    [speed, setSpeed] = useState(view.speed)
  const [available, options] = useState<Codec[]>([]),
    [codec, choose] = useState<Codec>('vp8')
  const [ready, result] = useState<Awaited<ReturnType<typeof generate>>>()
  const [state, stage] = useState(''),
    [percent, progress] = useState(0),
    [error, fail] = useState('')
  const ref = useRef<HTMLCanvasElement>(null),
    task = useRef<AbortController | null>(null)
  const busy = !!task.current
  const long = mode === 'long',
    video = mode === 'video'
  const cuts = long ? pages(list, scale) : []
  const duration = s.type === 'chat' ? timeline(s).duration / speed : 0
  const screenH = long ? cuts.reduce((a, c) => a + c.height, 0) : h
  const disabled = !list.flow.blocks.length || (video && (!available.length || duration > 60000))
  useEffect(() => {
    if (ref.current)
      draw(ref.current, list, 1, { scroll: long ? 0 : view.scroll, visible: list.flow.blocks.length })
  }, [view, list, long])
  useEffect(() => {
    let cancelled = false
    if (video) {
      options([])
      codecs(w * scale, h * scale).then((v) => {
        if (!cancelled) {
          options(v)
          if (v.length) choose(v[0])
        }
      })
    }
    return () => {
      cancelled = true
    }
  }, [w, h, scale, video])
  useEffect(() => () => task.current?.abort(), [])
  function cancel() {
    task.current?.abort()
    close()
  }
  async function start() {
    if (task.current) return
    const job = new AbortController()
    task.current = job
    fail('')
    try {
      const out = await generate(
        studio.project,
        list,
        { mode, scale, speed, codec, scroll: view.scroll },
        job.signal,
        (label, n) => {
          stage(label)
          progress(n)
        },
      )
      if (!job.signal.aborted) {
        result(out)
        stage('已生成，可下载')
      }
    } catch (e) {
      if (!job.signal.aborted) {
        fail(errorText(e))
        stage('生成失败，可重试')
      }
    } finally {
      task.current = null
    }
  }
  function reset() {
    stage('')
    result(undefined)
    fail('')
  }
  return (
    <Modal
      title="导出作品"
      close={cancel}
      footer={
        <>
          <button className="btn" onClick={cancel}>
            {busy ? '取消生成' : '关闭'}
          </button>
          {ready ? (
            <button
              className="btn primary"
              onClick={() => {
                download(ready.file, ready.name)
                stage('已发起下载，请在浏览器中查看')
              }}
            >
              <Download />
              下载作品
            </button>
          ) : (
            <button disabled={busy || disabled} className="btn primary" onClick={start}>
              {busy ? '生成中…' : error ? '重试' : '生成作品'}
            </button>
          )}
        </>
      }
    >
      <div className="row export-summary">
        <canvas ref={ref} />
        <div>
          <h3>
            {templates[id].label} · {s.device === 'ios' ? 'iPhone' : 'Android'}
          </h3>
          <p>
            {w * scale} × {screenH * scale} px{' '}
            {cuts.length > 1
              ? '· 分段 ZIP，共 ' + cuts.length + ' 页'
              : video
                ? '· ' + (duration / 1000).toFixed(2) + ' 秒'
                : '· PNG'}
          </p>
          <small>底部保留模拟标识</small>
        </div>
      </div>
      {!availableFont() && <p className="notice">未检测到首选字体，将使用系统回退字体，请核对预览。</p>}
      <fieldset disabled={busy} onChange={reset}>
        <div className="two">
          <Select
            label="导出范围"
            value={mode}
            set={(v) => set(v as Format)}
            items={Object.fromEntries(
              templates[id].outputs.map((v) => [
                v,
                v === 'screen' ? '屏幕 PNG' : v === 'long' ? '长图 / 分段 ZIP' : '对话视频',
              ]),
            )}
          />
          <Select
            label="倍率"
            value={String(scale)}
            items={{ 1: '1×', 2: '2×', 3: '3×' }}
            set={(v) => resize(+v)}
          />
        </div>
        {video && (
          <div className="two">
            <Select
              label="视频格式"
              value={codec}
              set={(v) => choose(v as Codec)}
              items={Object.fromEntries(
                available.map((c) => [
                  c,
                  extension(c).toUpperCase() + (c === 'recorder' ? ' · 实时录制' : ' · 逐帧'),
                ]),
              )}
            />
            <Select
              label="视频速度"
              value={String(speed)}
              items={{ '0.5': '0.5×', 1: '1×', 2: '2×' }}
              set={(v) => setSpeed(+v)}
            />
          </div>
        )}
      </fieldset>
      {!list.flow.blocks.length ? (
        <p role="alert">请先添加内容</p>
      ) : video && !available.length ? (
        <p role="alert">未检测到视频编码器，请改用静态图或在 HTTPS / localhost 打开。</p>
      ) : video && duration > 60000 ? (
        <p role="alert">超过 60 秒，请提高播放速度或拆分剧本。</p>
      ) : mode === 'screen' && list.scroll() > 0 ? (
        <p className="note">内容超出屏幕，仅导出当前可见部分。可选择长图保留全部内容。</p>
      ) : null}
      {busy && <progress max="100" value={percent} />}
      {state && (
        <p role="status">
          {state} {busy ? percent + '%' : ''}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {ready && (
        <>
          <button className="link" onClick={() => download(ready.manifest, 'manifest.json')}>
            另存导出清单
          </button>
          {!ready.logged && <p className="notice">导出记录未能写入本地，请另存清单。</p>}
        </>
      )}
    </Modal>
  )
}
