import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Maximize,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Smartphone,
  Sun,
} from 'lucide-react'
import { summary, templates, who } from '../domain/model'
import { draw, type Layout } from '../render/layout'
import { frameAt, timeline } from '../render/timeline'
import { studio } from '../state/studio'
import { Tool } from './common'

export type View = {
  scroll: number
  zoom: number | null
  speed: number
  inPlayback: boolean
  stop: () => void
}
export function Preview({ list, view }: { list: Layout; view: View }) {
  const { t, scroll, flow } = list,
    { id, s, w, h } = t
  const chat = s.type === 'chat'
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const [fit, resize] = useState(0.7),
    [zoom, scale] = useState(view.zoom)
  const z = zoom ?? fit
  const [speed, setSpeed] = useState(view.speed)
  const [play, setPlay] = useState<'stopped' | 'playing' | 'paused' | 'ended'>('stopped')
  const pos = useRef(0)
  const schedule = useMemo(() => (chat ? timeline(s) : null), [chat, s])
  const paused = play === 'paused',
    playing = play === 'playing'
  const max = scroll()
  useLayoutEffect(() => {
    view.inPlayback = paused || playing
  }, [view, paused, playing])
  useLayoutEffect(() => {
    const el = stage.current!
    const observer = new ResizeObserver(() => {
      if (el.clientWidth)
        resize(
          Math.max(
            0.24,
            Math.min(
              (el.clientHeight - (innerWidth < 900 ? 46 : innerHeight > 850 ? 61 : 58)) / h,
              (el.clientWidth - 52) / w,
              1.35,
            ),
          ),
        )
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [h, w])
  useLayoutEffect(() => {
    const el = canvas.current!
    const paint = () => draw(el, list, 2, { scroll: view.scroll, visible: flow.blocks.length })
    view.stop = () => {
      pos.current = 0
      setPlay('stopped')
      view.scroll = chat ? max : 0
      paint()
    }
    view.stop()
    const pan = (delta: number) => {
      if (!max) return
      setPlay('stopped')
      pos.current = 0
      view.scroll = Math.max(0, Math.min(max, view.scroll + delta))
      paint()
    }
    const wheel = (e: WheelEvent) => {
      if (!max) return
      const prev = view.scroll
      pan(e.deltaY)
      if (prev !== view.scroll) e.preventDefault()
    }
    let previous = 0
    const start = (e: TouchEvent) => {
      previous = e.touches[0].clientY
    }
    const move = (e: TouchEvent) => {
      const y = e.touches[0].clientY
      pan(previous - y)
      previous = y
    }
    const key = (e: KeyboardEvent) => {
      const dy: Record<string, number> = {
        ArrowUp: -60,
        ArrowDown: 60,
        Home: -max,
        End: max,
        PageDown: h / 2,
        PageUp: -h / 2,
      }
      if (!e.isComposing && dy[e.key]) {
        pan(dy[e.key])
        e.preventDefault()
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('touchstart', start)
    el.addEventListener('touchmove', move)
    el.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('keydown', key)
    }
  }, [list, view, max, flow, chat, h])
  useEffect(() => {
    if (!playing || !schedule) return
    let timer = 0,
      prev = performance.now()
    function tick(now: number) {
      if (!schedule || !canvas.current) return
      pos.current += Math.max(0, now - prev) * speed
      prev = now
      const frame = frameAt(pos.current, list, schedule)
      draw(canvas.current, list, 2, frame)
      if (pos.current < schedule.duration) timer = requestAnimationFrame(tick)
      else {
        view.scroll = max
        setPlay('ended')
      }
    }
    tick(prev)
    return () => cancelAnimationFrame(timer)
  }, [playing, schedule, speed, list, view, max])
  function zoomTo(n: number | null) {
    view.zoom = n === null ? null : Math.min(1.5, Math.max(0.5, Math.round(n * 100) / 100))
    scale(view.zoom)
  }
  const change = (prop: string, v: unknown) => studio.change((scene) => Reflect.set(scene, prop, v))
  const text = chat
    ? s.messages.map((m) => (who(s, m)?.name ?? '系统') + ' ' + summary(m)).join('。')
    : s.type === 'call'
      ? s.phase
      : s.body
  const single = templates[id].supportedDevices.length === 1
  return (
    <section className="studio" aria-label="实时预览">
      <div className="studio-top row">
        <b className="live">实时预览</b>
        <div className="grow" />
        <label className="btn">
          <Smartphone />
          {s.device === 'ios' ? 'iPhone' : 'Android'}
          {!single && <ChevronDown />}
          <select
            aria-label="预览设备"
            title={single ? '此模板仅支持 iOS' : '预览设备'}
            disabled={single}
            value={s.device}
            onChange={(e) => change('device', e.target.value)}
          >
            <option value="ios">iPhone</option>
            {!single && <option value="android">Android</option>}
          </select>
        </label>
        <label className="btn">
          {s.dark ? <Moon /> : <Sun />}
          {s.dark ? '深色' : '浅色'}
          <ChevronDown />
          <select
            aria-label="预览主题"
            value={s.dark ? 'dark' : 'light'}
            onChange={(e) => change('dark', e.target.value === 'dark')}
          >
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </label>
      </div>
      <div className="stage" ref={stage}>
        <div
          className={'phone ' + s.device}
          style={{ width: w * z, height: h * z, borderRadius: w * z * (t.android ? 0.09 : 0.138) + 11 }}
        >
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label={templates[id].label + '模拟预览，' + s.title + '。' + text}
            style={{ borderRadius: w * z * (t.android ? 0.09 : 0.138), touchAction: max ? 'pan-x' : 'auto' }}
          />
        </div>
      </div>
      <div className="tools row">
        {chat && (
          <>
            <button
              className="btn primary"
              disabled={!s.messages.length}
              onClick={() => {
                if (playing) setPlay('paused')
                else {
                  if (!paused) pos.current = 0
                  setPlay('playing')
                }
              }}
            >
              {playing ? <Pause /> : play === 'ended' ? <RotateCcw /> : <Play fill="currentColor" />}
              {playing ? '暂停' : paused ? '继续' : play === 'ended' ? '重播' : '播放'}
            </button>
            <select
              aria-label="播放速度"
              value={speed}
              onChange={(e) => {
                view.speed = +e.target.value
                setSpeed(view.speed)
              }}
            >
              {[0.5, 1, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <i />
          </>
        )}
        <Tool name="缩小" disabled={z <= 0.5} onClick={() => zoomTo(z - 0.1)}>
          <Minus />
        </Tool>
        <button className="zoom" title="自动适配" onClick={() => zoomTo(null)}>
          {Math.round(z * 100)}%
        </button>
        <Tool name="放大" disabled={z >= 1.5} onClick={() => zoomTo(z + 0.1)}>
          <Plus />
        </Tool>
        <i />
        <Tool name="适配窗口" onClick={() => zoomTo(null)}>
          <Maximize />
        </Tool>
      </div>
    </section>
  )
}
