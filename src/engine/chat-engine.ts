import type { StreamToken } from '../config/story'
import type { Scheduler } from './scheduler'

export interface StreamOptions {
  delay?: number
  baseSpeed?: number
  keepOrb?: boolean
  onLineExpand?: () => void
  onDone?: () => void
}

/**
 * Unhurried ChatGPT-Style Token Streaming Engine
 * Dynamically appends each token right before a soft breathing circular orb,
 * letting the bubble organically expand from single-line to multi-line prose!
 */
export function streamTokens(
  sched: Scheduler,
  el: HTMLElement,
  tokens: StreamToken[],
  opts: StreamOptions = {},
): void {
  const { delay = 0, baseSpeed = 118, keepOrb = false, onLineExpand, onDone } = opts
  el.innerHTML = ''
  const orb = document.createElement('span')
  orb.className = 'stream-orb'
  el.appendChild(orb)

  if (sched.reduced) {
    el.innerHTML = tokens.map((t) => (typeof t === 'string' ? t : t.html ?? '')).join('')
    if (onLineExpand) onLineExpand()
    if (onDone) onDone()
    return
  }

  let acc = delay
  let expandedNotified = false

  tokens.forEach((tok, idx) => {
    const isObj = typeof tok === 'object'
    const content = isObj ? tok.html ?? '' : tok
    const pause = isObj && tok.pause ? tok.pause : 0

    if (content) {
      sched.later(() => {
        if (content === '<br>') {
          el.insertBefore(document.createElement('br'), orb)
          if (!expandedNotified) {
            expandedNotified = true
            if (onLineExpand) onLineExpand()
          }
        } else {
          const span = document.createElement('span')
          span.className = 'tok'
          span.innerHTML = content
          el.insertBefore(span, orb)
          requestAnimationFrame(() => span.classList.add('in'))
          if (!expandedNotified && el.scrollHeight > 36) {
            expandedNotified = true
            if (onLineExpand) onLineExpand()
          }
        }

        if (idx === tokens.length - 1) {
          sched.later(() => {
            if (!keepOrb) orb.classList.add('done')
            if (onDone) onDone()
          }, 520)
        }
      }, acc)
    } else if (idx === tokens.length - 1) {
      sched.later(() => {
        if (!keepOrb) orb.classList.add('done')
        if (onDone) onDone()
      }, acc + 520)
    }

    const jitter = content ? ((idx * 29) % 42) - 12 : 0
    acc += (content ? Math.max(72, baseSpeed + jitter) : 0) + pause
  })
}

export interface ChatRefs {
  topbar: HTMLElement
  thread: HTMLElement
  composerDock: HTMLElement
  composerPlaceholder: HTMLElement
  composerTyped: HTMLElement
  composerSend: HTMLButtonElement
}

/**
 * Flagship ChatGPT-Grade Conversation UI Engine
 * Clean tonal bubbles (no avatars), subtle post-stream icon bar, choreographed dark composer
 * with Submit (↑) <-> Stop (■) morph, and borderless shimmering Reasoning Trace.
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

  mountAiBubble(startExpanded = false): { shell: HTMLElement; body: HTMLElement; actions: HTMLElement } {
    const row = document.createElement('div')
    row.className = 'msg-row ai'
    row.innerHTML = `
      <div class="ai-bubble-shell${startExpanded ? ' expanded' : ''}">
        <div class="ai-bubble-body"></div>
      </div>
      <div class="ai-actions" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
      </div>
    `
    this.refs.thread.appendChild(row)
    const shell = row.querySelector('.ai-bubble-shell') as HTMLElement
    const body = row.querySelector('.ai-bubble-body') as HTMLElement
    const actions = row.querySelector('.ai-actions') as HTMLElement
    void shell.offsetWidth
    shell.classList.add('mounted')
    return { shell, body, actions }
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
      }, 420 + idx * 960)
    })

    const finishAt = 420 + notes.length * 960 + 480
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
      let acc = 140
      chars.forEach((ch, idx) => {
        this.sched.later(() => {
          this.refs.composerTyped.textContent += ch
          if (idx === 0) send.classList.add('ready')
          if (idx === chars.length - 1) {
            dock.classList.remove('typing')
            onDone()
          }
        }, acc)
        acc += 118 + ((idx * 23) % 34)
      })
    }, 480)
  }

  scrollBottom(): void {
    this.refs.thread.scrollTo({
      top: this.refs.thread.scrollHeight,
      behavior: this.sched.reduced ? 'auto' : 'smooth',
    })
  }
}
