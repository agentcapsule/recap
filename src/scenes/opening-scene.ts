import { AUTHOR_NAME, OPENING_PRESET } from '../config/presets'
import { themeStore } from '../config/theme'
import { ChatEngine, streamTokens } from '../engine/chat-engine'
import { getActiveDays } from '../model'
import { drawHeroCapsule, setupHiDpiCanvas } from '../visuals/capsule-hero'
import type { SceneContext, SceneController } from './types'

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export class OpeningScene implements SceneController {
  readonly id = 's-opening'
  readonly kind = 'opening' as const
  readonly navName = '绕线成囊 · 开启胶囊'
  readonly tag = '开场'
  readonly dur = 24500
  readonly note =
    '极细线条绕圈成光学胶囊 → 点击后四步慢变形为聊天气泡 → 慢速流式问候 → 自动发送请求 → 无框思考流光与实时磨砂转场。'
  readonly el: HTMLElement

  private readonly heroCanvas: HTMLCanvasElement
  private readonly morphCanvas: HTMLCanvasElement
  private readonly heroAnchor: HTMLElement
  private readonly traceSvg: SVGSVGElement
  private readonly tracePath: SVGPathElement
  private readonly traceNib: SVGCircleElement
  private readonly titleBlock: HTMLElement
  private readonly s1Foot: HTMLElement
  private readonly chat: ChatEngine
  private readonly traceLen: number
  private readonly yearText: string
  private readonly activeDays: number | null

  private capPhase = 0
  private hoverTarget = 0
  private hoverVal = 0
  private levitating = false
  private waitingForCapClick = false

  constructor(private readonly ctx: SceneContext) {
    const { capsule } = ctx
    this.yearText = String(capsule.year)
    this.activeDays = getActiveDays(capsule)
    const obsNote = OPENING_PRESET.observedNote(capsule.observed)

    const sec = document.createElement('section')
    sec.className = 'scene surface-obs scene-opening'
    sec.dataset.surface = 'surface-obs'
    sec.id = this.id

    sec.innerHTML = `
      <canvas class="morph-canvas" aria-hidden="true"></canvas>

      <div class="chat-topbar">
        <div class="chat-model-btn">
          <span>${AUTHOR_NAME}</span>
          <span class="chat-model-ver">${this.yearText}</span>
          <svg class="chat-model-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m6 9 6 6 6-6"/>
          </svg>
        </div>
      </div>

      <button class="stage-dir-fab" type="button" aria-label="打开目录">目录</button>

      <div class="s1-hero-stage">
        <div class="hero-cap-anchor" id="heroCapAnchor" role="button" tabindex="0" aria-label="轻点开启 ${this.yearText} 年度胶囊">
          <div class="cap-invite-ring" aria-hidden="true"></div>
          <canvas class="hero-cap-canvas"></canvas>
          <svg class="hero-trace-svg" viewBox="0 0 320 230" fill="none" aria-hidden="true">
            <g transform="translate(160 115) rotate(-24)">
              <path
                class="hero-trace-path"
                d="M 0 56.32 L 63.36 56.32 A 56.32 56.32 0 0 0 63.36 -56.32 L -63.36 -56.32 A 56.32 56.32 0 0 0 -63.36 56.32 Z"
              />
              <circle class="hero-trace-nib" cx="0" cy="56.32" r="2.8"/>
            </g>
          </svg>
        </div>

        <div class="s1-title-block" id="s1TitleBlock">
          <h2 class="s1-main-title"></h2>
          <span class="s1-click-hint">
            <span class="s1-hint-dot"></span>
            <span>${OPENING_PRESET.clickHint}</span>
          </span>
          ${obsNote ? `<span class="s1-obs-note"></span>` : ''}
        </div>
      </div>

      <div class="chat-thread"></div>

      <div class="composer-scrim">
        <div class="composer-dock">
          <div class="composer-box">
            <div class="composer-prompt-line">
              <span class="composer-placeholder">${OPENING_PRESET.composerPlaceholder}</span>
              <span class="composer-typed"></span>
              <span class="composer-caret" aria-hidden="true"></span>
            </div>
            <div class="composer-bar">
              <div class="composer-tools">
                <span class="composer-plus" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <path d="M12 5v14M5 12h14"/>
                  </svg>
                </span>
                <span class="composer-chip" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>
                  </svg>
                  <span>年度胶囊</span>
                </span>
              </div>
              <button class="composer-send" type="button" aria-label="发送">
                <svg class="ic-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 19V5"/>
                  <path d="M6.5 10.5L12 5L17.5 10.5"/>
                </svg>
                <span class="ic-stop" aria-hidden="true"></span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="chrome-foot">
        <span>${this.yearText}</span>
        <span>${AUTHOR_NAME.toUpperCase()}</span>
      </div>
    `

    sec.querySelector('.s1-main-title')!.textContent = OPENING_PRESET.title(capsule.year)
    if (obsNote) {
      sec.querySelector('.s1-obs-note')!.textContent = obsNote
    }
    sec.querySelector<HTMLButtonElement>('.stage-dir-fab')!.onclick = () => ctx.onOpenDirectory()

    this.el = sec
    this.heroCanvas = sec.querySelector('.hero-cap-canvas') as HTMLCanvasElement
    this.morphCanvas = sec.querySelector('.morph-canvas') as HTMLCanvasElement
    this.heroAnchor = sec.querySelector('.hero-cap-anchor') as HTMLElement
    this.traceSvg = sec.querySelector('.hero-trace-svg') as unknown as SVGSVGElement
    this.tracePath = sec.querySelector('.hero-trace-path') as unknown as SVGPathElement
    this.traceNib = sec.querySelector('.hero-trace-nib') as unknown as SVGCircleElement
    this.titleBlock = sec.querySelector('.s1-title-block') as HTMLElement
    this.s1Foot = sec.querySelector('.chrome-foot') as HTMLElement
    this.traceLen = this.tracePath.getTotalLength()

    this.chat = new ChatEngine(
      {
        topbar: sec.querySelector('.chat-topbar') as HTMLElement,
        thread: sec.querySelector('.chat-thread') as HTMLElement,
        composerDock: sec.querySelector('.composer-dock') as HTMLElement,
        composerPlaceholder: sec.querySelector('.composer-placeholder') as HTMLElement,
        composerTyped: sec.querySelector('.composer-typed') as HTMLElement,
        composerSend: sec.querySelector('.composer-send') as HTMLButtonElement,
      },
      ctx.sched,
    )

    this.heroAnchor.addEventListener('mouseenter', () => {
      if (this.waitingForCapClick) this.hoverTarget = 1
    })
    this.heroAnchor.addEventListener('mouseleave', () => {
      this.hoverTarget = 0
    })
    const activate = () => {
      if (!this.waitingForCapClick) return
      this.beginSequentialMorph()
    }
    this.heroAnchor.addEventListener('click', activate)
    this.heroAnchor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        activate()
      }
    })
  }

  private reset(): void {
    this.levitating = false
    this.waitingForCapClick = false
    this.hoverTarget = 0
    this.hoverVal = 0

    this.heroAnchor.classList.remove('clickable', 'pressing', 'handed-off')
    this.heroCanvas.classList.remove('revealed')
    this.morphCanvas.classList.remove('active')
    this.traceSvg.classList.remove('fade')
    this.tracePath.style.strokeDasharray = `${this.traceLen}`
    this.tracePath.style.strokeDashoffset = `${this.traceLen}`
    this.traceNib.style.opacity = '0'
    this.titleBlock.classList.remove('show', 'dismiss')
    this.s1Foot.classList.remove('quiet')
    this.chat.reset()

    setupHiDpiCanvas(this.heroCanvas, 320, 230).clearRect(0, 0, 320, 230)
    const sr = this.ctx.stage.getBoundingClientRect()
    setupHiDpiCanvas(this.morphCanvas, sr.width || 390, sr.height || 844).clearRect(
      0,
      0,
      sr.width || 390,
      sr.height || 844,
    )
  }

  private startCapsuleLevitation(): void {
    if (this.levitating) return
    this.levitating = true
    const tk = this.ctx.sched.currentToken
    const g = setupHiDpiCanvas(this.heroCanvas, 320, 230)

    const render = () => {
      if (!this.ctx.sched.isAlive(tk) || !this.levitating) return
      this.capPhase += this.ctx.sched.reduced ? 0 : 0.021
      this.hoverVal += (this.hoverTarget - this.hoverVal) * 0.1
      g.clearRect(0, 0, 320, 230)
      drawHeroCapsule(g, {
        cx: 160,
        cy: 115,
        scale: 0.88,
        angleDeg: -24,
        gap: 0,
        showYear: true,
        yearText: this.yearText,
        withShadow: true,
        style: themeStore.get().capsuleStyle,
        phase: this.capPhase,
        hoverBoost: this.hoverVal,
      })
      this.ctx.sched.trackRaf(requestAnimationFrame(render))
    }
    this.ctx.sched.trackRaf(requestAnimationFrame(render))
  }

  private drawHeroStill(): void {
    const g = setupHiDpiCanvas(this.heroCanvas, 320, 230)
    g.clearRect(0, 0, 320, 230)
    drawHeroCapsule(g, {
      cx: 160,
      cy: 115,
      scale: 0.88,
      angleDeg: -24,
      gap: 0,
      showYear: true,
      yearText: this.yearText,
      withShadow: true,
      style: themeStore.get().capsuleStyle,
      phase: 0,
      hoverBoost: 0,
    })
  }

  private animateLineOrbit(duration: number, onDone: () => void): void {
    const tk = this.ctx.sched.currentToken
    this.tracePath.style.strokeDasharray = `${this.traceLen}`
    this.tracePath.style.strokeDashoffset = `${this.traceLen}`
    this.traceNib.style.opacity = '1'
    const start = performance.now()

    const step = (now: number) => {
      if (!this.ctx.sched.isAlive(tk)) return
      const raw = this.ctx.sched.reduced ? 1 : Math.min(1, (now - start) / duration)
      const e = easeInOutCubic(raw)
      const drawn = e * this.traceLen
      this.tracePath.style.strokeDashoffset = `${(this.traceLen - drawn).toFixed(2)}`
      const pt = this.tracePath.getPointAtLength(drawn)
      this.traceNib.setAttribute('cx', pt.x.toFixed(1))
      this.traceNib.setAttribute('cy', pt.y.toFixed(1))

      if (raw < 1) {
        this.ctx.sched.trackRaf(requestAnimationFrame(step))
      } else {
        this.tracePath.style.strokeDashoffset = '0'
        this.traceNib.style.opacity = '0'
        onDone()
      }
    }
    this.ctx.sched.trackRaf(requestAnimationFrame(step))
  }

  private beginSequentialMorph(): void {
    if (!this.waitingForCapClick) return
    this.waitingForCapClick = false
    this.ctx.onBeatChange(2)

    this.heroAnchor.classList.remove('clickable')
    this.heroAnchor.classList.add('pressing')
    this.titleBlock.classList.add('dismiss')
    this.s1Foot.classList.add('quiet')

    this.ctx.sched.later(() => {
      this.heroAnchor.classList.remove('pressing')
      const sr = this.ctx.stage.getBoundingClientRect()
      const ar = this.heroAnchor.getBoundingClientRect()
      const W = sr.width || 390
      const H = sr.height || 844
      const startCx = ar.left - sr.left + ar.width / 2
      const startCy = ar.top - sr.top + ar.height / 2 + Math.sin(this.capPhase) * 3.2

      const targetW = 224
      const targetH = 48
      const targetR = 22
      const targetCx = 22 + targetW / 2
      const targetCy = 76 + targetH / 2

      const capW = 2 * (72 + 64) * 0.88
      const capH = 2 * 64 * 0.88
      const capR = 64 * 0.88

      const g = setupHiDpiCanvas(this.morphCanvas, W, H)
      this.levitating = false
      this.heroAnchor.classList.add('handed-off')
      this.morphCanvas.classList.add('active')

      const tk = this.ctx.sched.currentToken
      const startTime = performance.now()
      const style = themeStore.get().capsuleStyle
      let topbarShown = false

      const T1_END = 980
      const T2_START = 1220
      const T2_END = 2120
      const T3_START = 2360
      const T3_END = 3300
      const T4_START = 3540
      const T4_END = 4580

      const frame = (now: number) => {
        if (!this.ctx.sched.isAlive(tk)) return
        const el = this.ctx.sched.reduced ? T4_END : now - startTime
        g.clearRect(0, 0, W, H)

        if (el < T2_START) {
          const p = Math.min(1, el / T1_END)
          const e = easeInOutCubic(p)
          drawHeroCapsule(g, {
            cx: startCx,
            cy: startCy,
            scale: 0.88,
            angleDeg: lerp(-24, 0, e),
            gap: 0,
            showYear: true,
            yearText: this.yearText,
            withShadow: true,
            shadowAlpha: Math.max(0, 1 - p * 1.4),
            interiorAlpha: 1,
            style,
            phase: 0,
          })
        } else if (el < T3_START) {
          const p = Math.min(1, (el - T2_START) / (T2_END - T2_START))
          const e = easeInOutCubic(p)
          drawHeroCapsule(g, {
            cx: startCx,
            cy: startCy,
            scale: 0.88,
            angleDeg: 0,
            gap: 0,
            showYear: true,
            yearText: this.yearText,
            withShadow: false,
            shadowAlpha: 0,
            interiorAlpha: 1 - e,
            style,
            phase: 0,
          })
        } else if (el < T4_START) {
          const p = Math.min(1, (el - T3_START) / (T3_END - T3_START))
          const e = easeInOutCubic(p)
          drawHeroCapsule(g, {
            cx: startCx,
            cy: startCy,
            angleDeg: 0,
            withShadow: false,
            morphW: lerp(capW, targetW, e),
            morphH: lerp(capH, targetH, e),
            morphR: lerp(capR, targetR, e),
            bubbleBlend: lerp(0, 0.86, e),
            style,
          })
        } else {
          if (!topbarShown) {
            topbarShown = true
            this.chat.showTopbar()
          }
          const p = Math.min(1, (el - T4_START) / (T4_END - T4_START))
          const e = easeInOutQuart(p)
          const arcOffsetX = -Math.sin(p * Math.PI) * 14
          drawHeroCapsule(g, {
            cx: lerp(startCx, targetCx, e) + arcOffsetX,
            cy: lerp(startCy, targetCy, e),
            angleDeg: 0,
            withShadow: false,
            morphW: targetW,
            morphH: targetH,
            morphR: targetR,
            bubbleBlend: lerp(0.86, 1, e),
            style,
          })
        }

        if (el < T4_END) {
          this.ctx.sched.trackRaf(requestAnimationFrame(frame))
        } else {
          this.beginSlowGreetingStream()
        }
      }
      this.ctx.sched.trackRaf(requestAnimationFrame(frame))
    }, 200)
  }

  private beginSlowGreetingStream(): void {
    this.ctx.onBeatChange(3)
    const { shell, body, actions } = this.chat.mountAiBubble(false)

    this.ctx.sched.later(() => {
      this.morphCanvas.classList.remove('active')
    }, 60)

    const tokens = OPENING_PRESET.greetingTokens(this.ctx.capsule.year, this.activeDays)
    streamTokens(this.ctx.sched, body, tokens, {
      delay: 420,
      baseSpeed: 122,
      onLineExpand: () => {
        shell.classList.add('expanded')
      },
      onDone: () => {
        actions.classList.add('show')
        this.ctx.sched.later(() => this.runAutoComposerBeat(), 720)
      },
    })
  }

  private runAutoComposerBeat(): void {
    this.ctx.onBeatChange(4)
    this.chat.showComposer()

    const sendBtn = this.el.querySelector('.composer-send') as HTMLButtonElement
    this.ctx.sched.later(() => {
      this.chat.autoTypePrompt(OPENING_PRESET.userPrompt, () => {
        this.ctx.sched.later(() => {
          sendBtn.classList.add('pressed')
          this.ctx.sched.later(() => {
            sendBtn.classList.remove('pressed')
            this.runThinkingAndVeilBeat()
          }, 220)
        }, 640)
      })
    }, 680)
  }

  private runThinkingAndVeilBeat(): void {
    this.ctx.onBeatChange(5)
    this.chat.clearComposerText()
    this.chat.setComposerStopping(true)
    this.chat.recedeComposer()
    this.chat.appendUserMessage(OPENING_PRESET.userPrompt)

    this.ctx.sched.later(() => {
      this.chat.appendReasoningTrace(
        OPENING_PRESET.thinkingTitleActive,
        OPENING_PRESET.thinkingTitleDone,
        OPENING_PRESET.thinkingNotes(this.activeDays),
        () => {
          this.ctx.sched.later(() => {
            this.ctx.transitions.shroudChatIntoScene2(() => {
              this.ctx.onRequestScene(1, { keepChatBackdrop: true })
            })
          }, 680)
        },
      )
    }, 580)
  }

  private enterHeroReadyBeat(): void {
    this.ctx.onBeatChange(1)
    this.waitingForCapClick = true
    this.heroAnchor.classList.add('clickable')
    this.titleBlock.classList.add('show')

    if (this.ctx.isAutoDemo()) {
      this.ctx.sched.later(() => {
        if (!this.waitingForCapClick) return
        this.hoverTarget = 1
        this.ctx.sched.later(() => {
          if (this.waitingForCapClick) this.beginSequentialMorph()
        }, 560)
      }, 1750)
    }
  }

  play(startBeat = 0): void {
    this.reset()

    if (this.ctx.sched.reduced) {
      this.tracePath.style.strokeDashoffset = '0'
      this.traceSvg.classList.add('fade')
      this.heroCanvas.classList.add('revealed')
      this.drawHeroStill()
      this.enterHeroReadyBeat()
      return
    }

    if (startBeat === 0) {
      this.ctx.onBeatChange(0)
      this.ctx.sched.later(() => {
        this.animateLineOrbit(2100, () => {
          this.heroCanvas.classList.add('revealed')
          this.startCapsuleLevitation()
          this.ctx.sched.later(() => this.traceSvg.classList.add('fade'), 450)
          this.ctx.sched.later(() => this.enterHeroReadyBeat(), 820)
        })
      }, 360)
      return
    }

    if (startBeat === 1) {
      this.traceSvg.classList.add('fade')
      this.heroCanvas.classList.add('revealed')
      this.startCapsuleLevitation()
      this.enterHeroReadyBeat()
      return
    }

    if (startBeat === 2) {
      this.traceSvg.classList.add('fade')
      this.heroCanvas.classList.add('revealed')
      this.drawHeroStill()
      this.waitingForCapClick = true
      this.titleBlock.classList.add('show')
      this.ctx.sched.later(() => this.beginSequentialMorph(), 220)
      return
    }

    if (startBeat === 3) {
      this.traceSvg.classList.add('fade')
      this.heroAnchor.classList.add('handed-off')
      this.s1Foot.classList.add('quiet')
      this.chat.showTopbar()
      this.beginSlowGreetingStream()
      return
    }

    if (startBeat === 4) {
      this.traceSvg.classList.add('fade')
      this.heroAnchor.classList.add('handed-off')
      this.s1Foot.classList.add('quiet')
      this.chat.showTopbar()
      const { body, actions } = this.chat.mountAiBubble(true)
      body.innerHTML = OPENING_PRESET.greetingPlainHtml(this.ctx.capsule.year, this.activeDays)
      actions.classList.add('show')
      this.ctx.sched.later(() => this.runAutoComposerBeat(), 180)
      return
    }

    if (startBeat === 5) {
      this.traceSvg.classList.add('fade')
      this.heroAnchor.classList.add('handed-off')
      this.s1Foot.classList.add('quiet')
      this.chat.showTopbar()
      const { body, actions } = this.chat.mountAiBubble(true)
      body.innerHTML = OPENING_PRESET.greetingPlainHtml(this.ctx.capsule.year, this.activeDays)
      actions.classList.add('show')
      this.chat.showComposer()
      this.ctx.sched.later(() => this.runThinkingAndVeilBeat(), 220)
    }
  }

  refreshTheme(): void {
    if (!this.levitating && this.heroCanvas.classList.contains('revealed')) {
      this.drawHeroStill()
    }
  }
}
