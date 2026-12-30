import { clamp, ease, easeIO, hash, lerp, LETTERS as letters, TAU as tau } from '../../core/AsciiEffects'
import { createMark, createFlight } from '../shared/flight'
import { wrapCanvasLine } from '../shared/canvasText'
import type { SceneDefinition } from '../../core/SceneTypes'
import { layoutCard, drawCardLogo, createCardExport } from '../shared/cardCanvas'
import { escapeHtml, scramblePool, scramblePortrait } from '../shared/cardText'
import html from './template.html?raw'
import css from './style.css?raw'

export const portraitScene: SceneDefinition<'08'> = {
  id: '08',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { requestAnimationFrame, cancelAnimationFrame, query: $, story } = scene
    const { sin, abs, floor, round, min, max, pow } = Math

    const paper = $<HTMLCanvasElement>('#paper').getContext('2d')!
    const sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    const sheet = $('#sheet'),
      browserWrap = $('#browser-wrap'),
      browser = $('#browser')
    const replayBtn = $('#replay')
    const btnPrev = $('#btn-prev'),
      btnNext = $('#btn-next'),
      btnRefresh = $('#btn-refresh')
    const addrUrl = $('#addr-url'),
      throbberEl = $('#throbber')
    const titleStripeEl = $('#title-stripe'),
      metaDaysEl = $('#meta-days')
    const heroLine1 = $('#hero-line1'),
      heroLine2 = $('#hero-line2'),
      heroSub = $('#hero-sub')
    const navTagsEl = $('#nav-tags'),
      dividerSlot = $('#divider-slot')
    const secLabel = $('#sec-label'),
      secStatus = $('#sec-status'),
      evidenceText = $('#evidence-text')
    const statusText = $('#status-text')
    const exportBtn = $('#export-btn')
    const address = `capsule://${story.year}/${story.slug}`
    const daysLabel = story.days > 0 ? `${story.year} · ${story.days} 天` : `${story.year} 年度档案`
    browser.setAttribute('aria-label', `${story.year} 年度档案浏览器`)
    metaDaysEl.textContent = daysLabel
    statusText.textContent = `Done · ${story.span}`
    heroLine1.textContent = story.titleLines[0]
    heroLine2.textContent = story.titleLines[1]
    heroSub.textContent = story.subtitle
    const tickTL = $('#tick-tl'),
      tickTR = $('#tick-tr'),
      tickBL = $('#tick-bl'),
      tickBR = $('#tick-br')

    let height = 844,
      ratio = 1

    // Shared 04/07 bird atlas & articulated ASCII rasteriser

    const activeLineChars = '-~=:/|^+!i|='
    const peakLineChars = '#@&%HX=+0158'
    const atlas = scene.atlas

    const mark = createMark(sky, atlas)

    const bird = createFlight(scene, sky, () => height)

    const params = new URLSearchParams(location.search)
    const forceStatic = params.get('static') === '1'

    function buildItems(st: typeof story) {
      return st.tags.map((t, i) => ({
        key: t.id,
        idx: i,
        code: `0${i + 1}`,
        label: t.label,
        hash: t.label,
        sec: `SECTION · 0${i + 1} ${t.label}`,
        evidence: t.evidence,
      }))
    }

    const items = buildItems(story)
    let activeIdx = clamp(parseInt(params.get('tag') ?? '', 10) || 0, 0, items.length - 1)
    let mode = params.get('state') === 'share' ? 'share' : 'browse' // 'browse' | 'share'
    let ready = false,
      raf = 0,
      start = 0,
      lastNow = 0,
      live = 0,
      introTime = 0
    const duration = 3.35 // Smooth entrance; no skip button needed (< 4s, matching 03 & 05)
    let dividerRect = { x: 36, y: 400, w: 318 }
    let throbberRect = { x: 320, y: 200, w: 28, h: 24 }
    let spanCur = { x0: 36, x1: 100 },
      spanFrom = { x0: 36, x1: 100 },
      spanTo = { x0: 36, x1: 100 },
      spanProg = 1
    let lastStripeTick = -1
    let evAnim = { active: false, t: 0, dur: 0.42, text: '' }
    let lastEvHtml = ''
    let lastHeroKey = ''

    const idxOf = (ch: string) => letters.indexOf(ch)
    function markChar(ch: string, band: number, x: number, y: number, w: number, h: number, a: number) {
      const i = idxOf(ch)
      if (i < 0 || a <= 0.01) return
      mark(i, band, x, y, w, h, a)
    }

    function renderTagNav() {
      navTagsEl.innerHTML = ''
      items.forEach((it, i) => {
        const btn = document.createElement('button')
        btn.className = 'web-link' + (mode === 'browse' && i === activeIdx ? ' is-active' : '')
        btn.type = 'button'
        btn.dataset.idx = String(i)
        btn.setAttribute('aria-pressed', mode === 'browse' && i === activeIdx ? 'true' : 'false')
        const s1 = document.createElement('span')
        s1.className = 'idx'
        s1.textContent = `#${it.code}`
        const s2 = document.createElement('span')
        s2.textContent = it.label
        btn.append(s1, s2)
        scene.on(btn, 'click', () => selectItem(i, true))
        navTagsEl.appendChild(btn)
      })
    }

    function getItemSpan(idx: number) {
      const btns = navTagsEl.querySelectorAll('.web-link')
      const el = btns[idx] || btns[0]
      if (!el) return { x0: dividerRect.x, x1: dividerRect.x + 64 }
      const sr = sheet.getBoundingClientRect()
      const br = el.getBoundingClientRect()
      const x0 = (br.left - sr.left) / ratio
      const x1 = (br.right - sr.left) / ratio
      return { x0, x1 }
    }

    function syncDynamicText(triggerScramble = false) {
      const cur = items[activeIdx] || items[0]
      addrUrl.textContent = mode === 'share' ? address : `${address}#${cur.hash}`
      secLabel.textContent = cur.sec
      secStatus.textContent = `${activeIdx + 1}/${items.length} · 200 OK`
      browserWrap.classList.toggle('is-share', mode === 'share')
      exportBtn.hidden = false

      const btns = navTagsEl.querySelectorAll('.web-link')
      btns.forEach((b, i) => {
        const on = mode === 'browse' && i === activeIdx
        b.classList.toggle('is-active', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })

      if (triggerScramble && !scene.reducedMotion && !forceStatic && mode === 'browse') {
        evAnim = { active: true, t: 0, dur: 0.4, text: cur.evidence }
        lastEvHtml = ''
      } else if (mode === 'browse') {
        evAnim.active = false
        if (introTime >= duration || scene.reducedMotion || forceStatic) {
          evidenceText.textContent = cur.evidence
          lastEvHtml = cur.evidence
        }
      }
      $('#reading').textContent = [
        '我眼里的你',
        ...story.titleLines,
        story.subtitle,
        ...items.map((i) => i.label),
        mode === 'browse' ? cur.evidence : `${story.span}`,
      ].join(' ')
      $('#live').textContent = mode === 'share' ? '已切换为零隐私分享视图' : `${cur.label}：${cur.evidence}`
    }

    function measureCanvasSlots() {
      const sr = sheet.getBoundingClientRect()
      const dr = dividerSlot.getBoundingClientRect()
      dividerRect = {
        x: (dr.left - sr.left) / ratio,
        y: (dr.top + dr.height * 0.5 - sr.top) / ratio,
        w: dr.width / ratio,
      }
      const tr = throbberEl.getBoundingClientRect()
      throbberRect = {
        x: (tr.left - sr.left) / ratio,
        y: (tr.top - sr.top) / ratio,
        w: tr.width / ratio,
        h: tr.height / ratio,
      }
      const nextSpan = getItemSpan(activeIdx)
      spanTo = nextSpan
      if (spanProg >= 1) spanCur = { ...nextSpan }
    }

    function fitHeroDom(isCompact: boolean) {
      const vp = $('#viewport')
      const maxW = max(240, vp.clientWidth - (isCompact ? 28 : 36))
      const fitEl = (el: HTMLElement, base: number, floorPx: number) => {
        el.style.whiteSpace = 'nowrap'
        let sz = base
        el.style.fontSize = sz + 'px'
        while (sz > floorPx && el.scrollWidth > maxW) {
          sz = max(floorPx, sz - 0.5)
          el.style.fontSize = sz + 'px'
        }
        if (el.scrollWidth > maxW) el.style.whiteSpace = 'normal'
      }
      fitEl(heroLine1, isCompact ? 17.5 : 20, 14)
      fitEl(heroLine2, isCompact ? 25.5 : 30, 19)
    }

    function layout() {
      const card = layoutCard(scene, paper, sky, 0.048)
      ratio = card.ratio
      height = card.height
      const { isCompact, headBottom, btnTop } = card
      fitHeroDom(isCompact)
      const availTop = headBottom + (isCompact ? 12 : 18)
      const availBot = btnTop - (isCompact ? 14 : 20)
      const targetH = round(clamp(availBot - availTop - 8, isCompact ? 420 : 520, 620))
      browser.style.minHeight = targetH + 'px'
      const winH = browser.offsetHeight || targetH
      const winTop = round(
        clamp(availTop + (availBot - availTop - winH) * 0.45, availTop, max(availTop, availBot - winH)),
      )
      browserWrap.style.top = winTop + 'px'

      measureCanvasSlots()
    }

    function drawDivider(clock: number, alpha = 1) {
      if (alpha <= 0.01 || mode === 'share') return
      const cols = 42
      const x0 = dividerRect.x,
        w = dividerRect.w,
        y = dividerRect.y
      const span = mode === 'browse' ? spanCur : { x0: -999, x1: -999 }
      for (let c = 0; c < cols; c++) {
        const x = x0 + (c / (cols - 1)) * w
        const inRes = mode === 'browse' && x >= span.x0 - 3 && x <= span.x1 + 3
        const wave = floor(clock * 4.4 + c * 0.42 + hash(c * 31) * 5)
        const pulse = 0.78 + 0.22 * sin(clock * 3.2 + c * 0.38)
        if (inRes) {
          const ch = peakLineChars[abs(wave) % peakLineChars.length]
          const sz = 8.6 * (0.92 + 0.08 * pulse)
          markChar(ch, 2, x, y, sz * 0.92, sz * 1.2, alpha)
        } else {
          const ch = activeLineChars[abs(wave) % activeLineChars.length]
          markChar(
            ch,
            mode === 'browse' ? 0 : 1,
            x,
            y,
            5.6,
            7.0,
            (mode === 'browse' ? 0.48 : 0.34) * pulse * alpha,
          )
        }
      }
      sky.globalAlpha = 1
    }

    function drawThrobberBird(t: number, alpha = 1) {
      if (alpha <= 0.01) return
      // Compact crisp ASCII swallow perched & gently flapping inside the 28×24 throbber frame
      const cx = throbberRect.x + throbberRect.w * 0.5
      const cy = throbberRect.y + throbberRect.h * 0.5
      sky.save()
      sky.beginPath()
      sky.rect(throbberRect.x + 1, throbberRect.y + 1, throbberRect.w - 2, throbberRect.h - 2)
      sky.clip()
      bird(cx, cy + sin(t * 2.6) * 0.8, 0.085, sin(t * 1.8) * 0.1, t, alpha)
      sky.restore()
    }

    function updateAmbientDom(t: number) {
      const tick = floor(t * 4.5)
      if (tick === lastStripeTick) return
      lastStripeTick = tick
      let stripe = ''
      for (let i = 0; i < 14; i++) stripe += '=-~:'[abs(floor(hash(i * 7 + tick * 3) * 4))]
      titleStripeEl.textContent = stripe
      const c1 = scramblePool[abs(floor(hash(tick * 11 + 2) * scramblePool.length))]
      const c2 = scramblePool[abs(floor(hash(tick * 13 + 9) * scramblePool.length))]
      tickTL.textContent = '┌' + c1
      tickTR.textContent = c2 + '┐'
      tickBL.textContent = '└' + c2
      tickBR.textContent = c1 + '┘'
    }

    function updateTextReveals(sec: number, clock: number) {
      const isSettled = scene.reducedMotion || forceStatic || sec >= duration
      const cur = items[activeIdx] || items[0]
      const tickSeed = floor(clock * 14)

      // Hero lines scramble-reveal during opening (0.45 - 1.55s)
      const heroKey = isSettled ? 'done' : `${story.slug}|${floor(sec * 30)}`
      if (heroKey !== lastHeroKey) {
        lastHeroKey = heroKey
        if (isSettled) {
          heroLine1.textContent = story.titleLines[0]
          heroLine2.textContent = story.titleLines[1]
          heroSub.textContent = story.subtitle
        } else {
          heroLine1.innerHTML = scramblePortrait(story.titleLines[0], ease(0.4, 1.08, sec), tickSeed + 1)
          heroLine2.innerHTML = scramblePortrait(story.titleLines[1], ease(0.62, 1.35, sec), tickSeed + 7)
          heroSub.innerHTML = scramblePortrait(story.subtitle, ease(0.92, 1.62, sec), tickSeed + 13)
        }
      }

      // Evidence text reveal (opening OR user tag switch)
      if (mode === 'browse') {
        if (evAnim.active && !scene.reducedMotion && !forceStatic) {
          const p = clamp(evAnim.t / evAnim.dur)
          const h = p >= 1 ? escapeHtml(evAnim.text) : scramblePortrait(evAnim.text, p, tickSeed + 23)
          if (h !== lastEvHtml) {
            evidenceText.innerHTML = h
            lastEvHtml = h
          }
          if (p >= 1) evAnim.active = false
        } else if (!isSettled) {
          const p = ease(1.85, 3.15, sec)
          const h = p >= 1 ? escapeHtml(cur.evidence) : scramblePortrait(cur.evidence, p, tickSeed + 29)
          if (h !== lastEvHtml) {
            evidenceText.innerHTML = h
            lastEvHtml = h
          }
        } else if (lastEvHtml !== cur.evidence) {
          evidenceText.textContent = cur.evidence
          lastEvHtml = cur.evidence
        }
      }
    }

    function birdPosOnCurve(u: number) {
      // Single C∞ continuous cubic Bezier curve sweeping cleanly into the throbber box
      const p0 = { x: -44, y: dividerRect.y - 110 }
      const p1 = { x: 95, y: dividerRect.y - 185 }
      const p2 = { x: 255, y: dividerRect.y + 28 }
      const p3 = { x: throbberRect.x + throbberRect.w * 0.5, y: throbberRect.y + throbberRect.h * 0.5 }
      const m = 1 - u
      const x = m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x
      const y = m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y
      const dx = 3 * m * m * (p1.x - p0.x) + 6 * m * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x)
      const dy = 3 * m * m * (p1.y - p0.y) + 6 * m * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y)
      return { x, y, ang: Math.atan2(dy, dx) * 0.42 }
    }

    function compose(sec: number, dt = 0) {
      introTime = sec
      const isReduced = scene.reducedMotion || forceStatic
      if (!isReduced) live += dt
      if (evAnim.active) evAnim.t += dt
      if (spanProg < 1) {
        spanProg = min(1, spanProg + (dt > 0 ? dt / 0.26 : 1))
        const f = easeIO(spanProg)
        spanCur = { x0: lerp(spanFrom.x0, spanTo.x0, f), x1: lerp(spanFrom.x1, spanTo.x1, f) }
      }

      sky.clearRect(0, 0, 390, height)
      if (!isReduced) updateAmbientDom(live)
      else if (lastStripeTick === -1) updateAmbientDom(0)

      updateTextReveals(sec, isReduced ? 0 : live)

      // Divider fades in smoothly as bird sweeps across
      const divA = isReduced ? 1 : ease(1.3, 1.95, sec)
      drawDivider(isReduced ? 0 : live, divA)

      // Articulated swallow entrance -> docks into the browser Throbber box!
      const dockT = 1.72
      if (!isReduced && sec < dockT) {
        const u = easeIO(clamp(sec / dockT))
        const pos = birdPosOnCurve(u)
        const sc = lerp(0.32, 0.085, pow(u, 0.82))
        bird(pos.x, pos.y, sc, pos.ang, live, ease(0.0, 0.18, sec))
      } else {
        drawThrobberBird(isReduced ? 0.4 : live, 1)
      }

      sky.globalAlpha = 1
    }

    function tickLoop() {
      cancelAnimationFrame(raf)
      lastNow = performance.now()
      function frame(now: number) {
        const dt = clamp((now - lastNow) / 1000, 0.001, 0.05)
        lastNow = now
        compose(max(0, (now - start) / 1000), dt)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    function selectItem(idx: number, userAction = false) {
      const next = clamp(idx, 0, items.length - 1)
      const wasShare = mode === 'share'
      if (wasShare) mode = 'browse'
      const prevSpan = { ...spanCur }
      activeIdx = next
      layout()
      spanFrom = prevSpan
      spanTo = getItemSpan(activeIdx)
      spanProg = scene.reducedMotion || forceStatic ? 1 : 0
      syncDynamicText(userAction)
      if (scene.reducedMotion || forceStatic) {
        compose(duration, 0)
      } else if (introTime < duration) {
        start = performance.now() - duration * 1000
        compose(duration, 0)
      }
    }

    function stepItem(delta: number) {
      const next = (activeIdx + delta + items.length) % items.length
      selectItem(next, true)
    }

    function toggleShare() {
      mode = mode === 'browse' ? 'share' : 'browse'
      syncDynamicText(false)
      layout()
      if (scene.reducedMotion || forceStatic) compose(duration, 0)
    }

    function exportSharePng() {
      const ctx = createCardExport('portrait', 1440)

      // Top header
      ctx.fillStyle = '#181a20'
      ctx.font = '600 60px "Glow Sans SC Extended",sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText('我眼里的你', 86, 104)

      // Retro Browser Window
      const bx = 86,
        by = 300,
        bw = 908,
        bh = 840
      // 1-bit blue stipple offset shadow
      ctx.fillStyle = 'rgba(36,79,255,.42)'
      for (let y = by + 18; y <= by + bh + 18; y += 9) {
        for (let x = bx + 18; x <= bx + bw + 18; x += 9) {
          if (x > bx + bw || y > by + bh) {
            ctx.beginPath()
            ctx.arc(x, y, 2.5, 0, tau)
            ctx.fill()
          }
        }
      }
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(bx, by, bw, bh)
      ctx.strokeStyle = '#181a20'
      ctx.lineWidth = 3.5
      ctx.strokeRect(bx, by, bw, bh)

      // Title bar
      ctx.fillStyle = '#f3f3ed'
      ctx.fillRect(bx, by, bw, 62)
      ctx.strokeRect(bx, by, bw, 62)
      ctx.fillStyle = '#181a20'
      ctx.font = '500 21px "Archivo Expanded",sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText('CAPSULE BROWSER v2.6', bx + 24, by + 31)
      ctx.fillStyle = '#244fff'
      ctx.textAlign = 'right'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('=-~:=~-:=~:=~', bx + bw - 24, by + 31)

      // Toolbar
      const ty = by + 62,
        th = 88
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(bx, ty, bw, th)
      ctx.strokeRect(bx, ty, bw, th)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 32px Menlo,monospace'
      ;['‹', '›', '↻'].forEach((g, i) => {
        const qx = bx + 18 + i * 66,
          qy = ty + 16
        ctx.strokeStyle = '#181a20'
        ctx.lineWidth = 2.5
        ctx.strokeRect(qx, qy, 56, 56)
        ctx.fillText(g, qx + 28, qy + 29)
      })
      // Address bar
      const ax = bx + 222,
        ay = ty + 16,
        aw = bw - 222 - 92,
        ah = 56
      ctx.fillStyle = '#fff'
      ctx.fillRect(ax, ay, aw, ah)
      ctx.strokeRect(ax, ay, aw, ah)
      drawCardLogo(ctx, 'portrait', ax + 28, ay + 28)
      ctx.textAlign = 'left'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 25px Menlo,monospace'
      ctx.fillText(address, ax + 58, ay + 29)
      // Throbber box
      const tx = bx + bw - 76,
        tqy = ty + 16
      ctx.fillStyle = 'rgba(36,79,255,.07)'
      ctx.fillRect(tx, tqy, 58, 56)
      ctx.strokeRect(tx, tqy, 58, 56)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#244fff'
      ctx.font = '700 18px Menlo,monospace'
      ctx.fillText('v~v', tx + 29, tqy + 29)

      // Viewport content
      const vx = bx + 56,
        vy = ty + th + 62
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#244fff'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('┌~', vx, vy)
      ctx.textAlign = 'right'
      ctx.fillText('~┐', bx + bw - 56, vy)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#5a606d'
      ctx.font = '500 21px "Archivo Expanded",sans-serif'
      ctx.fillText(daysLabel, bx + bw / 2, vy + 2)

      const contentMaxW = bw - 112
      ctx.textAlign = 'left'
      ctx.fillStyle = '#181a20'
      let t1Sz = 58
      ctx.font = `600 ${t1Sz}px "Glow Sans SC Extended",sans-serif`
      while (t1Sz > 40 && ctx.measureText(story.titleLines[0]).width > contentMaxW) {
        t1Sz -= 2
        ctx.font = `600 ${t1Sz}px "Glow Sans SC Extended",sans-serif`
      }
      const t1Lines = wrapCanvasLine(ctx, story.titleLines[0], contentMaxW, 0)
      let cyText = vy + 108
      for (const ln of t1Lines) {
        ctx.fillText(ln, vx, cyText)
        cyText += round(t1Sz * 1.28)
      }

      ctx.fillStyle = '#244fff'
      let t2Sz = 88
      ctx.font = `600 ${t2Sz}px "Glow Sans SC Extended",sans-serif`
      while (t2Sz > 54 && ctx.measureText(story.titleLines[1]).width > contentMaxW) {
        t2Sz -= 2
        ctx.font = `600 ${t2Sz}px "Glow Sans SC Extended",sans-serif`
      }
      const t2Lines = wrapCanvasLine(ctx, story.titleLines[1], contentMaxW, 0)
      cyText += 8
      for (const ln of t2Lines) {
        ctx.fillText(ln, vx, cyText)
        cyText += round(t2Sz * 1.22)
      }

      ctx.fillStyle = '#5a606d'
      let subSz = 35
      ctx.font = `400 ${subSz}px "Glow Sans SC Extended",sans-serif`
      let subLines = wrapCanvasLine(ctx, story.subtitle, contentMaxW, 0)
      while (subLines.length > 2 && subSz > 27) {
        subSz -= 2
        ctx.font = `400 ${subSz}px "Glow Sans SC Extended",sans-serif`
        subLines = wrapCanvasLine(ctx, story.subtitle, contentMaxW, 0)
      }
      cyText += 22
      for (const ln of subLines) {
        ctx.fillText(ln, vx, cyText)
        cyText += round(subSz * 1.48)
      }

      // Anchor tags
      let ux = vx,
        uy = max(vy + 446, cyText + 28)
      items.forEach((it) => {
        const txt = `#${it.code} ${it.label}`
        ctx.font = '400 28px "Glow Sans SC Extended",sans-serif'
        const tw = ctx.measureText(txt).width + 18
        if (ux + tw > bx + bw - 56) {
          ux = vx
          uy += 64
        }
        ctx.fillStyle = '#181a20'
        ctx.fillText(txt, ux, uy)
        ctx.strokeStyle = 'rgba(24,26,32,.4)'
        ctx.setLineDash([6, 5])
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(ux, uy + 42)
        ctx.lineTo(ux + tw - 14, uy + 42)
        ctx.stroke()
        ctx.setLineDash([])
        ux += tw + 28
      })

      // Corner bottom ticks (clean zero-privacy share card — no divider or OBSERVED note)
      ctx.fillStyle = '#244fff'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('└~', vx, by + bh - 118)
      ctx.textAlign = 'right'
      ctx.fillText('~┘', bx + bw - 56, by + bh - 118)

      // Status bar (no dot fingerprint)
      const sy = by + bh - 64
      ctx.fillStyle = '#f3f3ed'
      ctx.fillRect(bx, sy, bw, 64)
      ctx.strokeStyle = '#181a20'
      ctx.lineWidth = 3.5
      ctx.strokeRect(bx, sy, bw, 64)
      ctx.fillStyle = '#244fff'
      ctx.fillRect(bx + 26, sy + 24, 16, 16)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText(`Done · ${story.span}`, bx + 56, sy + 32)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#5a606d'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillText('AGENT CAPSULE', bx + bw - 48, sy + 32)

      // Download PNG
      scene.savePng(ctx.canvas.toDataURL('image/png'), `agent-capsule-${story.year}-${story.slug}.png`)
    }

    function play() {
      cancelAnimationFrame(raf)
      lastHeroKey = ''
      lastEvHtml = ''
      lastStripeTick = -1
      evAnim.active = false
      if (scene.reducedMotion || forceStatic) {
        syncDynamicText(false)
        layout()
        compose(duration, 0)
        return
      }
      syncDynamicText(false)
      layout()
      start = performance.now()
      compose(0, 0)
      tickLoop()
    }

    scene.on(btnPrev, 'click', () => stepItem(-1))
    scene.on(btnNext, 'click', () => stepItem(1))
    scene.on(btnRefresh, 'click', (e) => {
      if (e.shiftKey) {
        play()
        return
      }
      if (mode === 'share') {
        mode = 'browse'
        syncDynamicText(true)
        layout()
      } else {
        syncDynamicText(true)
      }
    })
    scene.on(replayBtn, 'click', play)
    scene.on(exportBtn, 'click', exportSharePng)

    scene.on(window, 'hashchange', () => {
      if (!ready) return
      activeIdx = 0
      renderTagNav()
      play()
    })
    scene.on(window, 'keydown', (e) => {
      if (!ready) return
      if (e.key === 'ArrowLeft') {
        stepItem(-1)
      } else if (e.key === 'ArrowRight') {
        stepItem(1)
      } else if (e.key === 'Home') {
        selectItem(0, true)
      } else if (e.key === 'End') {
        selectItem(items.length - 1, true)
      } else if (e.key === 'Escape' && mode === 'share') {
        toggleShare()
      }
    })
    scene.on(window, 'resize', () => {
      if (ready) {
        layout()
        compose(introTime, 0)
      }
    })
    function onMotionChange() {
      if (ready) {
        replayBtn.hidden = scene.reducedMotion || forceStatic
        compose(duration, 0)
      }
    }

    Promise.all([
      ...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"')),
      ...[500, 600].map((w) => document.fonts.load(w + ' 12px "Archivo Expanded"')),
    ]).then(() => {
      if (scene.disposed) return
      renderTagNav()
      syncDynamicText(false)
      layout()
      ready = true
      replayBtn.hidden = scene.reducedMotion || forceStatic
      play()
    })

    return {
      onMotionChange,
      redraw: () => {
        if (ready && typeof compose === 'function') compose(introTime, 0)
      },
      step: (dir) => {
        if (dir === 1) {
          if (activeIdx < items.length - 1) {
            selectItem(activeIdx + 1, true)
            return true
          }
          return false
        }
        if (activeIdx > 0) {
          selectItem(activeIdx - 1, true)
          return true
        }
        return false
      },
      getState: () => ({ ready, introTime, activeIdx, itemCount: items.length, mode, throbberRect }),
    }
  },
}
