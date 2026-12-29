import generationGuide from '../config/generation-guide.txt?raw'
import type { SceneContext } from './types'

export const GUIDE_TITLE = '如何生成你的年度胶囊？'

export function createGenerationGuide(
  stage: HTMLElement,
  scenes: HTMLElement,
  onToast: SceneContext['onToast'],
) {
  const [intro, instruction, after = ''] = generationGuide.split('```').map(part => part.trim())
  stage.insertAdjacentHTML('beforeend', `
    <div class="stage-modal entry-modal" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="entryGuideTitle">
      <div class="stage-modal-backdrop"></div>
      <div class="entry-glass">
        <div class="entry-glass-head">
          <h2 id="entryGuideTitle"></h2>
          <button type="button" class="icon-close-btn" aria-label="关闭生成说明">
            <svg class="lucide lucide-x" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div class="entry-guide-body scrollable-area" tabindex="0">
          <p class="entry-intro"></p>
          <div class="entry-command">
            <p class="entry-prompt"></p>
            <button type="button" class="entry-copy">
              <svg class="lucide lucide-copy" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                <path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>
              </svg>
              复制指令
            </button>
          </div>
        </div>
        <a class="entry-details" href="https://github.com/agentcapsule/recap#2026-%E5%B9%B4%E5%BA%A6%E8%83%B6%E5%9B%8A" target="_blank" rel="noopener noreferrer">
          查看详情
          <svg class="lucide lucide-arrow-up-right" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M7 17 17 7M7 7h10v10"/>
          </svg>
        </a>
      </div>
    </div>
  `)

  const modal = stage.querySelector<HTMLElement>('.entry-modal')!
  const close = modal.querySelector<HTMLButtonElement>('.icon-close-btn')!
  const details = modal.querySelector<HTMLAnchorElement>('.entry-details')!
  const body = modal.querySelector<HTMLElement>('.entry-guide-body')!
  modal.querySelector('h2')!.textContent = GUIDE_TITLE
  body.querySelector('.entry-intro')!.textContent = intro
  for (const text of after.split(/\r?\n\r?\n/).filter(Boolean)) {
    const paragraph = document.createElement('p')
    paragraph.textContent = text
    body.append(paragraph)
  }

  let opener: HTMLElement | null = null
  function open(trigger: HTMLElement) {
    opener = trigger
    scenes.inert = true
    modal.classList.add('open')
    modal.setAttribute('aria-hidden', 'false')
    body.scrollTop = 0
    close.focus({ preventScroll: true })
  }

  function dismiss() {
    if (!opener) return
    scenes.inert = false
    opener.focus({ preventScroll: true })
    opener = null
    modal.classList.remove('open')
    modal.setAttribute('aria-hidden', 'true')
  }

  close.onclick = dismiss
  modal.querySelector<HTMLElement>('.stage-modal-backdrop')!.onclick = dismiss
  modal.onkeydown = (event) => {
    if (event.key === 'Escape') dismiss()
    if (event.key !== 'Tab') return
    if (event.shiftKey && event.target === close) {
      event.preventDefault()
      details.focus()
    } else if (!event.shiftKey && event.target === details) {
      event.preventDefault()
      close.focus()
    }
  }

  if (!instruction) {
    body.querySelector('.entry-command')!.remove()
  } else {
    const prompt = body.querySelector<HTMLElement>('.entry-prompt')!
    prompt.textContent = instruction
    body.querySelector('button')!.onclick = async () => {
      try {
        await navigator.clipboard.writeText(instruction)
        onToast('指令已复制')
      } catch {
        window.getSelection()?.selectAllChildren(prompt)
        onToast('无法自动复制，请手动复制指令。')
      }
    }
  }

  return { open, dismiss, isOpen: () => opener !== null }
}
