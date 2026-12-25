import {
  createElement,
  Pill,
  X,
  Menu,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  AudioLines,
  RotateCcw,
  Share2,
  ImageDown,
  FileUp,
  FileDown,
  Check,
  BookOpen,
  Download,
  Link2,
} from 'lucide'
import type { Capsule, Chapter } from './model'

const symbols = {
  Pill,
  X,
  Menu,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  AudioLines,
  RotateCcw,
  Share2,
  ImageDown,
  FileUp,
  FileDown,
  Check,
  BookOpen,
  Download,
  Link2,
}
type Icon = keyof typeof symbols
export function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) {
  const el = document.createElement(tag)
  el.className = cls
  if (text !== undefined) el.textContent = text
  return el
}
export function icon(name: Icon, size = 20) {
  const svg = createElement(symbols[name])
  for (const [k, v] of Object.entries({
    width: size,
    height: size,
    'aria-hidden': 'true',
    'stroke-width': '1.7',
  }))
    svg.setAttribute(k, String(v))
  return svg
}
export function button(label: string, symbol: Icon, fn: () => void, cls = 'round', text = false) {
  const b = node('button', cls)
  b.title = label
  b.type = 'button'
  b.setAttribute('aria-label', label)
  b.append(icon(symbol))
  if (text) b.append(node('span', '', label))
  b.onclick = fn
  return b
}
export const num = (n: number) => String(n).padStart(2, '0')
export const titleList = (c: Capsule) => [
  c.cover.title,
  ...c.chapters.map((x) => x.title),
  '一封年末来信',
  '年度胶囊',
]
export function showChapter(ch: Chapter, n: number, c: Capsule) {
  const box = node('div', 'copy ' + ch.type)
  const top = node('div', 'eyebrow', '第 ' + num(n) + ' 章')
  box.append(top, node('h1', '', ch.title))
  if ('items' in ch) {
    const list = node('div', 'entries')
    for (const entry of ch.items) {
      const row = node('div', 'entry')
      row.append(node('div', 'label', entry.label), node('p', '', entry.text))
      list.append(row)
    }
    box.append(list)
  } else if (ch.type === 'conversation') {
    for (const msg of ch.messages) {
      const line = node('div', 'message ' + msg.role)
      line.append(
        node('small', '', msg.role === 'reader' ? c.recipient.name : c.author.name),
        node('p', '', msg.text),
      )
      box.append(line)
    }
  } else if (ch.type === 'narrative') {
    for (const item of ch.paragraphs) box.append(node('p', 'paragraph', item))
  } else if (ch.type === 'quote') {
    box.append(node('div', 'quote-mark', '“'), node('blockquote', '', ch.quote))
    if (ch.label) box.append(node('div', 'label', ch.label))
  }
  if (ch.note) box.append(node('p', 'note', ch.note))
  return box
}
export function letterText(c: Capsule) {
  const l = c.letter
  return [l.salutation, ...l.paragraphs, l.signature, l.date].join('\n\n')
}
export function letter(c: Capsule) {
  const article = node('article', 'copy letter')
  const date = c.letter.date.split('-').map(Number)
  article.append(
    node('div', 'eyebrow', date[0] + ' 年 ' + date[1] + ' 月 ' + date[2] + ' 日'),
    node('h1', '', c.letter.salutation),
  )
  for (const p of c.letter.paragraphs) {
    if (p === '***') article.append(node('hr'))
    else if (p.startsWith('> ')) article.append(node('blockquote', '', p.replace(/^> /gm, '')))
    else if (/^\*\*.+\*\*$/.test(p)) article.append(node('p', 'strong', p.slice(2, -2)))
    else article.append(node('p', '', p))
  }
  article.append(node('p', 'signature', c.letter.signature), node('small', '', c.letter.date))
  return article
}
