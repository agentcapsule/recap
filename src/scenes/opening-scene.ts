import { GUIDE_TITLE } from './generation-guide'
import { AUTHOR_NAME, OPENING_PRESET } from '../config/presets'
import { themeStore } from '../config/theme'
import { ChatEngine, streamTokens } from '../engine/chat-engine'
import { getActiveDays } from '../model'
import { drawHeroCapsule, setupHiDpiCanvas } from '../visuals/capsule-hero'
import type { SceneContext, SceneController } from './types'

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export class OpeningScene implements SceneController {
  readonly id = 's-opening'
  readonly kind = 'opening' as const
  readonly navName = '绕线成囊 · 开启胶囊'
  readonly tag = '开场'
  readonly dur = 16500
  readonly note =
    '极细线条绕圈成光学胶囊 → 轻点后两半拆封放光并飞升化作极简徽标 → 无气泡直出流式问候 → 自动发送请求与思考转场。'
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

  constructor(
    private readonly ctx: SceneContext,
    guide?: { invalid: boolean; triggerImport(): void; openGuide(trigger: HTMLElement): void },
  ) {
    const { capsule } = ctx
    this.yearText = String(capsule.year)
    this.activeDays = getActiveDays(capsule)
    const obsNote = OPENING_PRESET.observedNote(capsule.observed)

    const sec = document.createElement('section')
    sec.className = 'scene surface-obs scene-opening'
    sec.classList.toggle('entry-guide', !!guide)
    sec.dataset.atmo = 'obs'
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
        <span class="foot-year">${this.yearText}</span>
        <span class="foot-brand">
          <span class="foot-brand-en">${AUTHOR_NAME.toUpperCase()}</span>
          <span class="foot-brand-cn">年度胶囊</span>
        </span>
      </div>
    `

    sec.querySelector('.s1-main-title')!.textContent = OPENING_PRESET.title(capsule.year)
    if (obsNote) {
      sec.querySelector('.s1-obs-note')!.textContent = obsNote
    }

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

    if (guide) {
      this.heroAnchor.setAttribute('aria-label', guide.invalid ? '导入年度胶囊 JSON 文件' : '查看年度胶囊生成说明')
      if (!guide.invalid) this.heroAnchor.setAttribute('aria-haspopup', 'dialog')
      this.titleBlock.innerHTML = `
        <h1 class="s1-main-title">${guide.invalid ? '打开你的年度胶囊' : this.yearText + ' 年度胶囊'}</h1>
        <p class="entry-description">${guide.invalid
          ? '这条链接不完整或已损坏。<br>完整链接包含 <code>#v2:</code> 和后面的全部内容。'
          : '从你和 AI 这一年的对话里，<br>读一份写给你的年度回顾。'
        }</p>
        <button type="button" class="pill-btn pill-primary generate-btn entry-help" aria-haspopup="dialog">${GUIDE_TITLE}</button>
        <div class="entry-actions">
          <a href="#sample">查看示例</a>
          <button type="button">导入 JSON</button>
        </div>
      `
      this.titleBlock.querySelector<HTMLButtonElement>('.entry-actions button')!.onclick = guide.triggerImport
      const generate = this.titleBlock.querySelector<HTMLButtonElement>('.entry-help')!
      generate.onclick = () => guide.openGuide(generate)
    }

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
      if (!guide) this.beginUnsealTransition()
      else if (guide.invalid) guide.triggerImport()
      else guide.openGuide(this.heroAnchor)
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
      requestAnimationFrame(render)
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

  /**
   * Continuous ~1.65s Optical Capsule Unseal & Luminous Ascent
   * Levels capsule -> gently parts the two shells with center seam light ->
   * glides & shrinks cleanly into the miniature AI presence emblem above
   * borderless direct-canvas output (no clunky grey bubble box!).
   */
  private beginUnsealTransition(): void {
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
      const thread = this.el.querySelector('.chat-thread') as HTMLElement
      const tr = thread.getBoundingClientRect()
      const ts = getComputedStyle(thread)
      const W = sr.width || 390
      const H = sr.height || 844
      const startScale = 0.88 * ((ar.width || 320) / 320)
      const startCx = ar.left - sr.left + ar.width / 2
      const startCy = ar.top - sr.top + ar.height / 2 + Math.sin(this.capPhase) * 3.2

      // Measure live .ai-emblem landing coordinates across all widths, safe-area insets & landscape
      const padL = parseFloat(ts.paddingLeft) || 24
      const padT = parseFloat(ts.paddingTop) || 8
      const targetCx = tr.left - sr.left + padL + 10.5
      const targetCy = tr.top - sr.top + padT + 7

      const g = setupHiDpiCanvas(this.morphCanvas, W, H)
      this.levitating = false
      this.heroAnchor.classList.add('handed-off')
      this.morphCanvas.classList.add('active')

      const tk = this.ctx.sched.currentToken
      const startTime = performance.now()
      const style = themeStore.get().capsuleStyle
      let topbarShown = false
      let streamMounted = false

      const TOTAL = 1660

      const frame = (now: number) => {
        if (!this.ctx.sched.isAlive(tk)) return
        const el = this.ctx.sched.reduced ? TOTAL : now - startTime
        g.clearRect(0, 0, W, H)

        // Phase 1 (0 -> 720ms): Level capsule from -24° -> 0° and part the two shells open
        const levelP = easeOutCubic(clamp01(el / 620))
        const angleDeg = lerp(-24, 0, levelP)
        const shadowAlpha = Math.max(0, 1 - clamp01(el / 420))

        // Gap opens cleanly (0 -> 28px), then gently closes back as capsule ascends to emblem
        const openP = easeOutCubic(clamp01((el - 100) / 560))
        const closeP = easeInOutCubic(clamp01((el - 660) / 680))
        const gap = 28 * openP * (1 - closeP)

        // Soft optical light blooms out of the parting seam, then exhales
        const glowRise = easeOutCubic(clamp01((el - 120) / 480))
        const glowFall = easeInOutCubic(clamp01((el - 620) / 620))
        const seamGlow = glowRise * (1 - glowFall)

        // Phase 2 (580 -> 1580ms): Graceful arc ascent & miniature scale convergence
        const flyP = easeInOutQuart(clamp01((el - 580) / 960))
        const arcX = -Math.sin(flyP * Math.PI) * 32
        const cx = lerp(startCx, targetCx, flyP) + arcX
        const cy = lerp(startCy, targetCy, flyP)
        const scale = lerp(startScale, 0.082, flyP)

        // Simplify interior engravings smoothly as scale decreases
        const interiorAlpha = 1 - easeInOutCubic(clamp01((el - 520) / 560))

        // Cross-fade seamlessly into the DOM miniature emblem at the final 220ms
        const fadeOutP = clamp01((el - 1420) / 240)
        const globalAlpha = 1 - easeOutCubic(fadeOutP)

        if (!topbarShown && el >= 760) {
          topbarShown = true
          this.chat.showTopbar()
        }

        if (!streamMounted && el >= 1380) {
          streamMounted = true
          this.beginDirectGreetingStream()
        }

        drawHeroCapsule(g, {
          cx,
          cy,
          scale,
          angleDeg,
          gap,
          showYear: true,
          yearText: this.yearText,
          withShadow: shadowAlpha > 0.01,
          shadowAlpha,
          interiorAlpha,
          seamGlow,
          globalAlpha,
          style,
          phase: 0,
        })

        // Delicate docking halo ripple as capsule lands at the AI emblem
        if (el >= 1300) {
          const ripP = clamp01((el - 1300) / 360)
          const ripE = easeOutCubic(ripP)
          const ripR = 6 + ripE * 22
          g.save()
          g.beginPath()
          g.arc(targetCx, targetCy, ripR, 0, Math.PI * 2)
          g.lineWidth = 1.1
          g.strokeStyle = `rgba(232,240,252,${0.44 * (1 - ripP)})`
          g.stroke()
          g.restore()
        }

        if (el < TOTAL) {
          this.ctx.sched.trackRaf(requestAnimationFrame(frame))
        } else {
          this.morphCanvas.classList.remove('active')
          if (!streamMounted) {
            streamMounted = true
            this.beginDirectGreetingStream()
          }
        }
      }
      this.ctx.sched.trackRaf(requestAnimationFrame(frame))
    }, 150)
  }

  private beginDirectGreetingStream(): void {
    this.ctx.onBeatChange(3)
    const { body, settle } = this.chat.mountAiTurn(false)

    const tokens = OPENING_PRESET.greetingTokens(this.ctx.capsule.year, this.activeDays)
    streamTokens(this.ctx.sched, body, tokens, {
      delay: 140,
      baseSpeed: 54,
      showCursor: true,
      onDone: () => {
        settle()
        this.ctx.sched.later(() => this.runAutoComposerBeat(), 480)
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
          }, 180)
        }, 380)
      })
    }, 420)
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
          }, 520)
        },
      )
    }, 360)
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
          if (this.waitingForCapClick) this.beginUnsealTransition()
        }, 480)
      }, 1450)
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
        this.animateLineOrbit(themeStore.get().capsuleStyle === 'signal' ? 850 : 1750, () => {
          this.heroCanvas.classList.add('revealed')
          this.startCapsuleLevitation()
          this.ctx.sched.later(() => this.traceSvg.classList.add('fade'), 360)
          this.ctx.sched.later(() => this.enterHeroReadyBeat(), 640)
        })
      }, 280)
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
      this.ctx.sched.later(() => this.beginUnsealTransition(), 180)
      return
    }

    if (startBeat === 3) {
      this.traceSvg.classList.add('fade')
      this.heroAnchor.classList.add('handed-off')
      this.s1Foot.classList.add('quiet')
      this.chat.showTopbar()
      this.beginDirectGreetingStream()
      return
    }

    if (startBeat === 4) {
      this.traceSvg.classList.add('fade')
      this.heroAnchor.classList.add('handed-off')
      this.s1Foot.classList.add('quiet')
      this.chat.showTopbar()
      const { body, actions } = this.chat.mountAiTurn(true)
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
      const { body, actions } = this.chat.mountAiTurn(true)
      body.innerHTML = OPENING_PRESET.greetingPlainHtml(this.ctx.capsule.year, this.activeDays)
      actions.classList.add('show')
      this.chat.showComposer()
      this.ctx.sched.later(() => this.runThinkingAndVeilBeat(), 200)
    }
  }

  refreshTheme(): void {
    if (!this.levitating && this.heroCanvas.classList.contains('revealed')) {
      this.drawHeroStill()
    }
  }
}
