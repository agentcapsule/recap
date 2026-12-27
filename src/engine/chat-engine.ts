import { AUTHOR_NAME } from '../config/presets'
import { locateEmphasis, readingTokens, tokensHtml, type StreamToken } from '../config/story'
import type { Scheduler } from './scheduler'

export interface StreamOptions {
  delay?: number
  baseSpeed?: number
  showCursor?: boolean
  keepCursor?: boolean
  scrollEl?: HTMLElement
  onDone?: () => void
}

export interface StreamParagraphsOptions {
  emphasis?: readonly string[]
  delay?: number
  baseSpeed?: number
  paraPause?: number
  showCursor?: boolean
  paraClass?: string
  scrollEl?: HTMLElement
  onDone?: () => void
}

export const AI_EMBLEM_SVG = `
  <svg class="ai-emblem spinning" viewBox="0 0 22 14" fill="none" aria-hidden="true">
    <g class="mc-ring">
      <rect x="2" y="3" width="18" height="8" rx="4" stroke="currentColor" stroke-width="1.2"/>
      <line x1="11" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="0.95"/>
      <path d="M11 3 H16 A4 4 0 0 1 16 11 H11 Z" fill="currentColor" opacity="0.26"/>
    </g>
  </svg>
`

/**
 * Silky Luminous Light-Ink Streaming Engine
 * Appends crisp token spans directly onto the canvas with zero blur-smear
 * and an optional whisper-delicate breathing cursor.
 */
export function streamTokens(
  sched: Scheduler,
  el: HTMLElement,
  tokens: StreamToken[],
  opts: StreamOptions = {},
): void {
  const {
    delay = 0,
    baseSpeed = 38,
    showCursor = false,
    keepCursor = false,
    scrollEl,
    onDone,
  } = opts

  el.innerHTML = ''

  if (sched.reduced) {
    el.innerHTML = tokensHtml(tokens)
    if (onDone) onDone()
    return
  }

  let cursor: HTMLSpanElement | null = null
  if (showCursor) {
    cursor = document.createElement('span')
    cursor.className = 'stream-cursor'
    el.appendChild(cursor)
  }

  let acc = delay

  const finish = () => {
    if (cursor && !keepCursor) {
      cursor.classList.add('done')
      sched.later(() => cursor?.remove(), 380)
    }
    if (onDone) onDone()
  }

  if (!tokens.length) {
    sched.later(finish, delay)
    return
  }

  tokens.forEach((tok, idx) => {
    const isObj = typeof tok === 'object'
    const content = isObj ? tok.html ?? '' : tok
    const pause = isObj && tok.pause ? tok.pause : 0

    if (content) {
      sched.later(() => {
        if (content === '<br>') {
          const br = document.createElement('br')
          if (cursor && cursor.parentNode === el) el.insertBefore(br, cursor)
          else el.appendChild(br)
        } else {
          const span = document.createElement('span')
          span.className = 'tok'
          span.innerHTML = content
          if (cursor && cursor.parentNode === el) el.insertBefore(span, cursor)
          else el.appendChild(span)
        }

        if (scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight + 6) {
          scrollEl.scrollTop = scrollEl.scrollHeight
        }

        if (idx === tokens.length - 1) {
          sched.later(finish, 260)
        }
      }, acc)
    } else if (idx === tokens.length - 1) {
      sched.later(finish, acc + 260)
    }

    const jitter = content ? ((idx * 17) % 16) - 6 : 0
    acc += (content ? Math.max(16, baseSpeed + jitter) : 0) + pause
  })
}

/**
 * Streams multi-paragraph direct-canvas AI prose into clean semantic <p> nodes
 * with controlled vertical rhythm and zero <br><br> spacing artifacts.
 */
export function streamParagraphs(
  sched: Scheduler,
  container: HTMLElement,
  paragraphs: readonly string[],
  opts: StreamParagraphsOptions = {},
): void {
  const {
    delay = 0,
    baseSpeed = 24,
    paraPause = 200,
    showCursor = false,
    paraClass = 'ai-para',
    scrollEl,
    onDone,
  } = opts

  container.innerHTML = ''
  if (!paragraphs.length) {
    if (onDone) sched.later(onDone, delay)
    return
  }

  const marks = locateEmphasis(paragraphs, opts.emphasis)
  if (sched.reduced) {
    paragraphs.forEach((text, idx) => {
      const p = document.createElement('p')
      p.className = paraClass
      if (marks.has(idx)) p.innerHTML = tokensHtml(readingTokens(text, marks.get(idx)))
      else p.textContent = text
      container.appendChild(p)
    })
    if (onDone) onDone()
    return
  }

  const runNext = (idx: number, startDelay: number) => {
    const p = document.createElement('p')
    p.className = paraClass
    container.appendChild(p)
    const tokens = readingTokens(paragraphs[idx], marks.get(idx))
    const isLast = idx === paragraphs.length - 1

    streamTokens(sched, p, tokens, {
      delay: startDelay,
      baseSpeed,
      showCursor,
      keepCursor: false,
      scrollEl,
      onDone: () => {
        if (isLast) {
          if (onDone) onDone()
        } else {
          runNext(idx + 1, paraPause)
        }
      },
    })
  }

  runNext(0, delay)
}

export interface ChatRefs {
  topbar: HTMLElement
  thread: HTMLElement
  composerDock: HTMLElement
  composerPlaceholder: HTMLElement
  composerTyped: HTMLElement
  composerSend: HTMLButtonElement
}

export interface MountedAiTurn {
  row: HTMLElement
  turn: HTMLElement
  emblem: SVGElement
  body: HTMLElement
  actions: HTMLElement
  settle: () => void
}

/**
 * Modern Direct-Canvas AI Conversation Engine
 * Borderless AI output straight on obsidian, sleek right-aligned user pills,
 * shimmering hairline reasoning trace, and floating dark composer.
 */
export class ChatEngine {
  constructor(
    private readonly refs: ChatRefs,
    private readonly sched: Scheduler,
  ) {}

  reset(): void {
    this.refs.topbar.classList.remove('show')
    this.refs.thread.innerHTML = ''
    this.refs.thread.classList.remove('active')
    this.refs.composerDock.classList.remove('show', 'active-focus', 'typing', 'receded')
    this.refs.composerPlaceholder.style.display = ''
    this.refs.composerTyped.textContent = ''
    this.refs.composerSend.classList.remove('ready', 'pressed', 'stopping')
  }

  showTopbar(): void {
    this.refs.topbar.classList.add('show')
    this.refs.thread.classList.add('active')
  }

  mountAiTurn(instant = false): MountedAiTurn {
    const row = document.createElement('div')
    row.className = 'msg-row ai'
    row.innerHTML = `
      <div class="ai-turn">
        <div class="ai-turn-brand">
          ${AI_EMBLEM_SVG}
          <span class="ai-brand-name">${AUTHOR_NAME}</span>
        </div>
        <div class="ai-turn-body"></div>
        <div class="ai-actions" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
        </div>
      </div>
    `
    this.refs.thread.appendChild(row)
    const turn = row.querySelector('.ai-turn') as HTMLElement
    const emblem = row.querySelector('.ai-emblem') as unknown as SVGElement
    const body = row.querySelector('.ai-turn-body') as HTMLElement
    const actions = row.querySelector('.ai-actions') as HTMLElement

    if (instant) {
      turn.classList.add('mounted', 'settled')
      emblem.classList.remove('spinning')
    } else {
      void turn.offsetWidth
      turn.classList.add('mounted')
    }

    return {
      row,
      turn,
      emblem,
      body,
      actions,
      settle() {
        turn.classList.add('settled')
        emblem.classList.remove('spinning')
        actions.classList.add('show')
      },
    }
  }

  appendUserMessage(text: string): HTMLElement {
    const row = document.createElement('div')
    row.className = 'msg-row user'
    row.innerHTML = `<div class="user-bubble">${text}</div>`
    this.refs.thread.appendChild(row)
    const bubble = row.querySelector('.user-bubble') as HTMLElement
    void bubble.offsetWidth
    bubble.classList.add('show')
    this.scrollBottom()
    return bubble
  }

  appendReasoningTrace(
    activeTitle: string,
    doneTitle: string,
    notes: string[],
    onDone?: () => void,
  ): HTMLElement {
    const row = document.createElement('div')
    row.className = 'msg-row ai'
    row.innerHTML = `
      <div class="thinking-block">
        <div class="thinking-trigger">
          <span class="thinking-label">${activeTitle}</span>
          <svg class="thinking-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m6 9 6 6 6-6"/>
          </svg>
        </div>
        <div class="thinking-rail">
          ${notes.map((n) => `<p class="think-note">${n}</p>`).join('')}
        </div>
      </div>
    `
    this.refs.thread.appendChild(row)
    const block = row.querySelector('.thinking-block') as HTMLElement
    const label = row.querySelector('.thinking-label') as HTMLElement
    const noteEls = [...row.querySelectorAll('.think-note')] as HTMLElement[]
    void block.offsetWidth
    block.classList.add('show')
    this.scrollBottom()

    noteEls.forEach((el, idx) => {
      this.sched.later(() => {
        noteEls.forEach((n) => n.classList.remove('active-thought'))
        el.classList.add('show', 'active-thought')
        this.scrollBottom()
      }, 300 + idx * 780)
    })

    const finishAt = 300 + notes.length * 780 + 380
    this.sched.later(() => {
      noteEls.forEach((n) => n.classList.remove('active-thought'))
      block.classList.add('finished')
      label.textContent = doneTitle
      this.setComposerStopping(false)
      if (onDone) onDone()
    }, finishAt)

    return block
  }

  showComposer(): void {
    this.refs.composerDock.classList.add('show')
  }

  setComposerStopping(stopping: boolean): void {
    this.refs.composerSend.classList.toggle('stopping', stopping)
  }

  recedeComposer(): void {
    this.refs.composerDock.classList.remove('active-focus', 'typing')
    this.refs.composerDock.classList.add('receded')
  }

  clearComposerText(): void {
    this.refs.composerTyped.textContent = ''
    this.refs.composerPlaceholder.style.display = ''
    this.refs.composerSend.classList.remove('ready')
  }

  autoTypePrompt(text: string, onDone: () => void): void {
    const dock = this.refs.composerDock
    const send = this.refs.composerSend

    dock.classList.add('active-focus')

    this.sched.later(() => {
      this.refs.composerPlaceholder.style.display = 'none'
      dock.classList.add('typing')

      if (this.sched.reduced) {
        this.refs.composerTyped.textContent = text
        send.classList.add('ready')
        dock.classList.remove('typing')
        onDone()
        return
      }

      const chars = [...text]
      let acc = 90
      chars.forEach((ch, idx) => {
        this.sched.later(() => {
          this.refs.composerTyped.textContent += ch
          if (idx === 0) send.classList.add('ready')
          if (idx === chars.length - 1) {
            dock.classList.remove('typing')
            onDone()
          }
        }, acc)
        acc += 72 + ((idx * 19) % 24)
      })
    }, 300)
  }

  scrollBottom(): void {
    this.refs.thread.scrollTo({
      top: this.refs.thread.scrollHeight,
      behavior: this.sched.reduced ? 'auto' : 'smooth',
    })
  }
}
