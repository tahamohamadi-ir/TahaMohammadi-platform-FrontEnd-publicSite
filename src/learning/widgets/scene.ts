/**
 * <lx-scene>: an illustrated SVG driven by sliders and a looping clock
 * (Learning v2 P6-08). The server draws the still picture; this adds the
 * sliders' effect and, when the scene has a `time`, a play button.
 */
import { num } from '../reader-strings'
import { bindParams, getVars, initVar, onVars } from '../vars'
import { player } from './motion'
import { renderSceneSvg, sceneVars, type SceneConfig } from './scene-model'

class LxScene extends HTMLElement {
  connectedCallback(): void {
    if (this.dataset.ready) return
    this.dataset.ready = '1'
    let data: { cfg: SceneConfig; vars: Record<string, number> }
    try {
      data = JSON.parse(
        this.querySelector(':scope > script[type="application/json"]')
          ?.textContent ?? '',
      )
    } catch {
      return
    }
    const { cfg } = data
    for (const [k, v] of Object.entries(data.vars)) if (k !== 't') initVar(k, v)
    bindParams(this, num)
    const stage = this.querySelector<HTMLElement>('.lx-sc__stage')!
    let t = cfg.time ? cfg.time.still : 0
    let queued = false
    const paint = () => {
      queued = false
      stage.innerHTML = renderSceneSvg(cfg, { ...getVars(), t })
    }
    const draw = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(paint)
    }
    onVars(sceneVars(cfg), draw)
    if (!cfg.time) return
    const period = cfg.time.period
    const slot = this.querySelector<HTMLElement>('.lx-sc__bar') ?? this
    player(this, slot, {
      loop: true,
      frame(s) {
        t = (s % period) / period
        paint()
      },
      done() {
        t = cfg.time!.still
        paint()
      },
    })
  }
}

if (!customElements.get('lx-scene')) customElements.define('lx-scene', LxScene)
