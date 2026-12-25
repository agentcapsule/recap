import './style.css'
import { gsap } from 'gsap'
import sample from '../examples/sample.json'
import { Studio } from './studio'
import { model, encode, decode, parseJson, MAX_BYTES, type Capsule } from './model'
import { button, node, num, icon, showChapter, titleList, letter, letterText } from './ui'
import { posterSheet, saveBlob } from './poster'
import { soundtrack } from './audio'

const app = document.querySelector<HTMLElement>('#app')!
const sheet = document.querySelector<HTMLDialogElement>('#sheet')!
const input = document.querySelector<HTMLInputElement>('#import')!
const studio = new Studio(document.querySelector('#studio')!)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const play = soundtrack()
let data: Capsule,
  index = 0,
  last = 0,
  titles: string[] = []
const header = node('header')
const logo = button('回到封面', 'Pill', () => go(0), 'logo')
logo.append(node('span', '', 'Capsule'))
const music = button('开启音乐', 'AudioLines', async () => {
  try {
    const on = await play()
    music.classList.toggle('playing', on)
    music.setAttribute('aria-pressed', String(on))
    music.title = on ? '关闭音乐' : '开启音乐'
    music.setAttribute('aria-label', music.title)
  } catch {
    popup('此浏览器无法播放声音')
  }
})
music.setAttribute('aria-pressed', 'false')
header.append(logo, music, button('章节目录', 'Menu', menu))
const main = node('main'),
  foot = node('footer'),
  progress = node('div', 'progress')
main.tabIndex = -1
const rail = node('nav')
rail.ariaLabel = '章节'
app.append(header, main, foot, rail, progress)
let slot: HTMLElement,
  kind = 'cover',
  scroller: HTMLElement
const next = () => go(index + 1),
  prev = () => go(index - 1)
function position(snap: boolean) {
  studio.position(slot, kind, index / last, snap)
}
function go(i: number, reset = false) {
  if (!data || i < 0 || i > last || (!reset && index === i)) return
  const dir = i >= index ? 1 : -1
  index = i
  kind =
    i === 0
      ? 'cover'
      : i === last
        ? 'finale'
        : i === last - 1
          ? 'letter'
          : data.chapters[i - 1].type
  app.dataset.page = kind
  document.title = titles[i] + ' · Capsule ' + data.year
  slot = node('div', 'object')
  slot.setAttribute('aria-hidden', 'true')
  scroller = node('section', 'reader')
  scroller.setAttribute('aria-label', titles[i])
  scroller.tabIndex = 0
  foot.replaceChildren()
  main.replaceChildren()
  if (kind === 'cover') {
    const heading = node('div', 'headline')
    heading.append(node('h1', 'year', String(data.year)), node('h2', '', data.cover.title))
    const end = node('div', 'intro')
    if (data.cover.subtitle) end.append(node('p', '', data.cover.subtitle))
    const start = button('开启胶囊', 'ArrowRight', next, 'action primary', true)
    end.append(start)
    main.append(heading, slot, end)
    foot.append(
      node('small', 'recipient', '给 ' + data.recipient.name),
      node('small', 'count', num(1) + ' / ' + num(last + 1)),
    )
  } else if (kind === 'finale') {
    const heading = node('div', 'headline')
    heading.append(
      node('small', 'eyebrow', data.year + '   /   CAPSULE'),
      node('h1', '', '这一年，已封存。'),
    )
    const end = node('div', 'intro')
    end.append(
      button(
        '生成海报',
        'ImageDown',
        () => posterSheet(popup('分享海报'), studio, data),
        'action primary',
        true,
      ),
      button('重新阅读', 'RotateCcw', () => go(0), 'link', true),
    )
    main.append(heading, slot, end)
    foot.append(
      button('上一页', 'ArrowUp', prev),
      node('small', 'count', num(i + 1) + ' / ' + num(last + 1)),
    )
  } else {
    const copy = kind === 'letter' ? letter(data) : showChapter(data.chapters[i - 1], i, data)
    scroller.append(copy)
    main.append(slot, scroller)
    foot.append(
      button('上一页', 'ArrowUp', prev),
      node('small', 'count', num(i + 1) + ' / ' + num(last + 1)),
    )
    if (kind === 'letter') {
      const end = button('封存这一年', 'ArrowRight', next, 'action primary', true)
      copy.append(end)
      foot.append(
        button('保存信件', 'FileDown', () =>
          saveBlob(
            new Blob([letterText(data)], { type: 'text/plain;charset=utf-8' }),
            'Letter-' + data.year + '.txt',
          ),
        ),
      )
    } else
      foot.append(
        button(i === last - 2 ? '读信' : '下一页', i === last - 2 ? 'BookOpen' : 'ArrowDown', next),
      )
  }
  Array.from(rail.children).forEach((b, k) => b.setAttribute('aria-current', String(i === k)))
  progress.style.transform = 'scaleX(' + (i + 1) / (last + 1) + ')'
  position(reset)
  if (!reset && !reduced.matches) {
    gsap.fromTo(
      [...main.children].filter((el) => el !== slot),
      { opacity: 0, y: 20 * dir },
      {
        opacity: 1,
        y: 0,
        duration: 0.55,
        delay: 0.14,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      },
    )
  }
  if (!reset) main.focus({ preventScroll: true })
}
function load(c: Capsule) {
  data = c
  titles = titleList(data)
  last = titles.length - 1
  studio.configure(data)
  rail.replaceChildren(...titles.map((s, n) => button(s, 'Pill', () => go(n), 'dot')))
  rail.hidden = titles.length > 16
  sheet.close()
  go(0, true)
}
function popup(label: string) {
  const top = node('div', 'sheet-head')
  top.append(
    node('h2', '', label),
    button('关闭', 'X', () => sheet.close()),
  )
  const body = node('div', 'sheet-body')
  sheet.replaceChildren(top, body)
  sheet.setAttribute('aria-label', label)
  if (!sheet.open) sheet.showModal()
  return body
}
sheet.onclick = (e) => {
  if (e.target === sheet && e.clientX !== 0) {
    const r = sheet.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      sheet.close()
  }
}
function choose() {
  input.value = ''
  input.click()
}
function menu() {
  const body = popup('章节目录')
  const list = node('div', 'menu')
  titles.forEach((s, i) => {
    const b = node('button', i === index ? 'current' : '')
    b.append(
      node('small', '', num(i + 1)),
      node('span', '', s),
      icon(i === index ? 'Check' : 'ChevronRight', 17),
    )
    b.onclick = () => {
      sheet.close()
      go(i)
    }
    list.append(b)
  })
  const bar = node('div', 'actions')
  bar.append(
    button('导入 JSON', 'FileUp', choose, 'link', true),
    button(
      '导出 JSON',
      'FileDown',
      () => {
        saveBlob(
          new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
          'capsule-' + data.year + '.json',
        )
      },
      'link',
      true,
    ),
  )
  if (location.protocol === 'https:' || location.protocol === 'http:') {
    bar.append(
      button(
        '个人链接',
        'Link2',
        () => {
          const q = popup('个人链接')
          const url = location.href.split('#')[0] + encode(data)
          q.append(node('p', '', '链接包含整封信。拿到链接的人都能阅读，部分应用可能截断长链接。'))
          const field = node('textarea')
          field.value = url
          field.readOnly = true
          const copy = button(
            '复制链接',
            'Link2',
            async () => {
              try {
                await navigator.clipboard.writeText(url)
                copy.querySelector('span')!.textContent = '已复制'
              } catch {
                field.select()
              }
            },
            'action',
            true,
          )
          q.append(field, copy)
        },
        'link',
        true,
      ),
    )
  }
  body.append(list, bar)
}
function fail(text: string) {
  const box = popup('无法打开胶囊')
  box.append(node('p', '', text), button('导入 JSON', 'FileUp', choose, 'action', true))
  if (!data) {
    box.append(
      button(
        '阅读公开示例',
        'BookOpen',
        () => {
          history.replaceState(null, '', location.href.split('#')[0])
          load(model.parse(sample))
        },
        'link',
        true,
      ),
    )
    sheet.oncancel = (e) => {
      if (!data) e.preventDefault()
    }
    sheet.onclose = () => {
      if (!data) load(model.parse(sample))
    }
  }
}
input.onchange = async () => {
  const f = input.files?.[0]
  if (!f) return
  if (f.size > MAX_BYTES) return fail('请选择 256 KB 以内的 JSON 文件。')
  try {
    const d = parseJson(await f.text())
    const hash = encode(d)
    if (location.hash === hash) load(d)
    else location.hash = hash
  } catch {
    fail('请检查章节类型、必填字段和文字长度。')
  }
}
function route() {
  try {
    load(location.hash ? decode(location.hash) : model.parse(sample))
  } catch {
    fail('链接不完整或格式不受支持，请确认已包含 #v1: 后的全部内容。')
  }
}
window.addEventListener('hashchange', route)
window.addEventListener('resize', () => {
  if (slot) position(true)
})
new ResizeObserver(() => {
  if (slot) position(true)
}).observe(main)
document.addEventListener('keydown', (e) => {
  if (sheet.open || !data || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') prev()
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(last)
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const delta = e.key === 'ArrowDown' ? 1 : -1
    if (kind === 'letter' || canScroll(delta)) return
    go(index + delta)
  } else return
  e.preventDefault()
})
function canScroll(dir: number) {
  if (!scroller.isConnected) return false
  return dir > 0
    ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 2
    : scroller.scrollTop > 2
}
let sx = 0,
  sy = 0,
  blocked = false
main.addEventListener(
  'touchstart',
  (e) => {
    sx = e.touches[0].clientX
    sy = e.touches[0].clientY
    blocked = kind === 'letter' || canScroll(1) || canScroll(-1) || e.touches.length !== 1
  },
  { passive: true },
)
main.addEventListener(
  'touchend',
  (e) => {
    if (!data || e.touches.length || sheet.open) return
    const dx = sx - e.changedTouches[0].clientX,
      dy = sy - e.changedTouches[0].clientY
    if (!blocked && Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx) * 1.35)
      go(index + Math.sign(dy))
    else if (
      e.target !== slot &&
      kind !== 'finale' &&
      Math.abs(dx) > 68 &&
      Math.abs(dx) > Math.abs(dy) * 2
    )
      go(index + Math.sign(dx))
  },
  { passive: true },
)
let px: number | undefined
main.addEventListener('pointerdown', (e) => {
  if (e.target === slot) {
    px = e.clientX
    slot.setPointerCapture(e.pointerId)
  }
})
main.addEventListener('pointermove', (e) => {
  if (px !== undefined) {
    studio.rotate(e.clientX - px)
    px = e.clientX
  }
})
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
  main.addEventListener(k, () => (px = undefined))
let lastWheel = 0
app.addEventListener(
  'wheel',
  (e) => {
    if (!data || sheet.open || kind === 'letter' || e.ctrlKey || canScroll(e.deltaY)) return
    const now = performance.now(),
      gap = now - lastWheel
    lastWheel = now
    if (gap > 380 && Math.abs(e.deltaY) > 5) go(index + Math.sign(e.deltaY))
  },
  { passive: true },
)
route()
