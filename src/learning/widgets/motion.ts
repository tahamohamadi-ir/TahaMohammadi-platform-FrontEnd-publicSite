/**
 * Shared playback for animated widgets (Learning v2 P6-07 motion): a
 * play/pause button, a requestAnimationFrame clock, and a one-time
 * autoplay when the widget scrolls into view. Nothing plays by itself when
 * the reader asks for reduced motion; the button still works, because then
 * the reader chose to start it. Every widget is complete without this.
 */
import { strings } from '../reader-strings'

export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches

export interface Player {
  play(): void
  pause(): void
  /** Back to the start, stopped. */
  reset(): void
  readonly playing: boolean
  readonly button: HTMLButtonElement
}

export interface PlayerOptions {
  /** Called every frame with seconds since the start; return false to stop. */
  frame(t: number): boolean | void
  /** Called when playback ends or is reset, to show the finished state. */
  done?(): void
  autoplay?: boolean
  /** Start again from zero after the end, until paused. */
  loop?: boolean
}

/** A play button placed in `slot`, driving `opts.frame`. */
export function player(
  host: HTMLElement,
  slot: HTMLElement,
  opts: PlayerOptions,
): Player {
  const t = strings()
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'lx-play'
  slot.append(button)
  let raf = 0
  let start = 0
  let elapsed = 0
  let playing = false
  const label = () => {
    button.textContent = playing ? `❚❚ ${t.animPause}` : `▶ ${t.animPlay}`
    button.setAttribute('aria-pressed', String(playing))
  }
  const tick = (now: number) => {
    if (!playing) return
    const s = elapsed + (now - start) / 1000
    if (opts.frame(s) === false) {
      if (opts.loop) {
        elapsed = 0
        start = now
      } else {
        playing = false
        elapsed = 0
        label()
        opts.done?.()
        return
      }
    }
    raf = requestAnimationFrame(tick)
  }
  const api: Player = {
    play() {
      if (playing) return
      playing = true
      start = performance.now()
      label()
      raf = requestAnimationFrame(tick)
    },
    pause() {
      if (!playing) return
      playing = false
      elapsed += (performance.now() - start) / 1000
      cancelAnimationFrame(raf)
      label()
    },
    reset() {
      playing = false
      elapsed = 0
      cancelAnimationFrame(raf)
      label()
      opts.done?.()
    },
    get playing() {
      return playing
    },
    button,
  }
  button.addEventListener('click', () => (playing ? api.pause() : api.play()))
  label()
  if (
    opts.autoplay !== false &&
    !reducedMotion() &&
    'IntersectionObserver' in window
  ) {
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        api.play()
      },
      { threshold: 0.45 },
    )
    io.observe(host)
  }
  return api
}

/** 0 → 1 over [a, b] seconds, eased. */
export const phase = (t: number, a: number, b: number): number => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
