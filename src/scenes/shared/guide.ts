import type { SceneContext } from '../../core/SceneTypes'
import html from './guide.html?raw'

export function mountGuide(scene: SceneContext<'01' | '10'>, trigger: HTMLElement) {
  scene.query('#sheet').insertAdjacentHTML('beforeend', html)
  const $ = scene.query
  const dialog = $<HTMLDialogElement>('#guide')
  const command = $('#agent-command')
  const status = $('#copy-command span')
  let reset = 0

  scene.on(trigger, 'click', () => {
    dialog.showModal()
    $('.guide-body').scrollTop = 0
  })
  // Keep report navigation idle while the dialog owns the keyboard and scroll.
  scene.on(dialog, 'keydown', event => event.stopPropagation())
  scene.on(dialog, 'wheel', event => event.stopPropagation())
  scene.on($('#guide .close-btn'), 'click', () => dialog.close())
  scene.on(dialog, 'click', event => {
    if (event.target === dialog) dialog.close()
  })
  scene.on($('#copy-command'), 'click', async () => {
    let copied = false
    try {
      await navigator.clipboard.writeText(command.textContent!)
      copied = true
    } catch {
      // Offline files and non-HTTPS previews may not expose the Clipboard API.
      const selection = window.getSelection()
      selection?.selectAllChildren(command)
      try {
        copied = document.execCommand('copy')
      } catch { /* Keep the text selected for manual copying. */ }
      if (copied) selection?.removeAllRanges()
    }
    status.textContent = copied ? '已复制' : '请手动复制'
    scene.clearTimeout(reset)
    reset = scene.setTimeout(() => { status.textContent = '复制指令' }, 2200)
  })
}
