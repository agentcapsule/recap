export type CapsuleStyle = 'wireframe' | 'smoked' | 'signal'
export type FontPreset = 'swiss' | 'editorial' | 'geek' | 'warm'

export interface ThemeState {
  capsuleStyle: CapsuleStyle
  fontPreset: FontPreset
}

type Listener = (state: ThemeState) => void

class ThemeStore {
  private state: ThemeState = {
    capsuleStyle: 'wireframe',
    fontPreset: 'swiss',
  }
  private listeners = new Set<Listener>()
  private stageEl: HTMLElement | null = null

  attach(stageEl: HTMLElement): void {
    this.stageEl = stageEl
    this.syncDom()
  }

  get(): ThemeState {
    return { ...this.state }
  }

  setCapsuleStyle(style: CapsuleStyle): void {
    this.state.capsuleStyle = style
    this.syncDom()
    this.emit()
  }

  setFontPreset(font: FontPreset): void {
    this.state.fontPreset = font
    this.syncDom()
    this.emit()
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private syncDom(): void {
    if (!this.stageEl) return
    this.stageEl.classList.remove('cap-wireframe', 'cap-smoked', 'cap-signal')
    this.stageEl.classList.add(`cap-${this.state.capsuleStyle}`)
    this.stageEl.classList.remove('font-swiss', 'font-editorial', 'font-geek', 'font-warm')
    this.stageEl.classList.add(`font-${this.state.fontPreset}`)
  }

  private emit(): void {
    const snap = this.get()
    this.listeners.forEach((fn) => fn(snap))
  }
}

export const themeStore = new ThemeStore()
