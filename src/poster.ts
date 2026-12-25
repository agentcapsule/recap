import { Studio } from './studio'
import type { Capsule } from './model'
import { button, node } from './ui'

export function download(url: string, name: string) {
  const a = node('a')
  a.href = url
  a.download = name
  a.click()
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  download(url, name)
  setTimeout(() => URL.revokeObjectURL(url), 45000)
}

function textBlock(
  g: CanvasRenderingContext2D,
  text: string,
  mid: number,
  width: number,
  maxHeight: number,
  size: number,
) {
  const breaks = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' })
  let lines: string[] = []
  while (size > 12) {
    lines = ['']
    g.font = '550 ' + size + 'px "Helvetica Neue", Arial, "PingFang SC", sans-serif'
    for (const { segment: ch } of breaks.segment(text)) {
      if (ch === '\n') {
        lines.push('')
        continue
      }
      const line = lines.at(-1)! + ch
      if (g.measureText(line).width > width && !/^[。？！…”、，,.]/.test(ch)) lines.push(ch)
      else lines[lines.length - 1] = line
    }
    if (lines.length * size * 1.45 <= maxHeight) break
    size -= 2
  }
  lines.forEach((l, i) =>
    g.fillText(l, 540, mid + (i - (lines.length - 1) / 2) * size * 1.45, width + 40),
  )
}
export function renderPoster(studio: Studio, c: Capsule, text?: string) {
  const canvas = node('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const g = canvas.getContext('2d')!
  studio.renderPoster(g, 1080, 1440, !!text)
  g.textBaseline = 'middle'
  g.fillStyle = '#142131'
  g.font = 'bold 44px Helvetica, sans-serif'
  g.fillText('Capsule', 76, 97)
  g.textAlign = 'right'
  g.fillText(String(c.year), 1004, 97)
  g.textAlign = 'center'
  if (text) textBlock(g, text, 971, 865, 457, 76)
  else textBlock(g, c.cover.title, 1100, 912, 175, 73)
  g.strokeStyle = '#8394a7'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(76, 1255)
  g.lineTo(1004, 1255)
  g.stroke()
  g.fillStyle = '#3b5068'
  g.font = '34px Helvetica, sans-serif'
  g.fillText('agent-capsule.ai', 540, 1342)
  return canvas
}
export function posterSheet(body: HTMLElement, studio: Studio, c: Capsule) {
  let index = 0,
    file: File | undefined,
    renderId = 0
  const preview = node('img', 'preview')
  preview.alt = '海报预览'
  const actions = node('div', 'actions')
  const toggle = node('div', 'selector')
  const name = node('span')
  const message = node('small', 'status')
  const save = button(
    '保存图片',
    'Download',
    () => {
      if (file) saveBlob(file, file.name)
    },
    'action',
    true,
  )
  const share = button(
    '分享图片',
    'Share2',
    async () => {
      if (!file) return
      try {
        await navigator.share({ files: [file] })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') message.textContent = '可长按图片保存'
      }
    },
    'action secondary',
    true,
  )
  function render() {
    const id = ++renderId
    name.textContent = index ? '摘录 ' + index + ' / ' + c.posters.length : '年度胶囊'
    save.disabled = true
    share.hidden = true
    const canvas = renderPoster(studio, c, index ? c.posters[index - 1].text : undefined)
    preview.src = canvas.toDataURL()
    canvas.toBlob((blob) => {
      if (id !== renderId) return
      if (!blob) {
        message.textContent = '请长按图片保存'
        return
      }
      file = new File([blob], 'capsule-' + c.year + '-' + index + '.png', { type: 'image/png' })
      save.disabled = false
      share.hidden = !navigator.canShare?.({ files: [file] })
    })
  }
  const change = (d: number) => {
    index = (index + d + c.posters.length + 1) % (c.posters.length + 1)
    render()
  }
  toggle.append(
    button('上一张', 'ChevronLeft', () => change(-1)),
    name,
    button('下一张', 'ChevronRight', () => change(1)),
  )
  actions.append(save, share)
  body.append(preview, toggle, actions, message)
  render()
}
