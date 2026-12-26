import type { AppSnapshot, CapsuleApp } from './app'
import { themeStore, type CapsuleStyle, type FontPreset } from './config/theme'

/**
 * Pluggable Desktop Studio Inspector Rail
 * Dynamically mounts beside the 9:16 stage in dev / studio builds ONLY.
 * Completely tree-shaken out of production `pnpm build` output (0 bytes shipped).
 */
export function mountStudioRail(app: CapsuleApp): () => void {
  const { shell } = app
  shell.classList.add('studio-enabled')

  const spacer = document.createElement('div')
  spacer.className = 'studio-spacer'
  shell.prepend(spacer)

  const rail = document.createElement('aside')
  rail.className = 'rail'
  rail.id = 'rail'
  rail.setAttribute('aria-label', '视觉控制台')
  rail.innerHTML = `
    <div class="rail-brand">
      <h1 id="railTitle">Capsule</h1>
      <button class="rail-collapse-btn" id="btnHideRail" type="button" title="收起控制台，进入纯净竖屏舞台 (H)">纯净舞台</button>
    </div>
    <p class="rail-sub">开发期视觉调试控制台（正式构建自动剥离）。支持导入 v2 JSON、切换材质字体或按 H 进入纯净舞台。</p>

    <div class="rail-actions">
      <button class="btn btn-primary" id="btnAuto" type="button">▶ 全程自动演示</button>
      <button class="btn btn-ghost" id="btnReplay" type="button">重播本幕</button>
    </div>

    <div class="rail-data-actions">
      <button class="btn btn-ghost" id="railImportBtn" type="button">导入 v2 JSON</button>
      <button class="btn btn-ghost" id="railExportBtn" type="button">导出 JSON</button>
    </div>

    <div class="ctrl-group">
      <span class="rail-label">首屏 6 拍直达（默认绕线后停在 B2 待点）</span>
      <div class="beat-grid">
        <button class="beat-btn on" data-beat="0" type="button"><span class="bn">B1</span><span>绕圈</span></button>
        <button class="beat-btn" data-beat="1" type="button"><span class="bn">B2</span><span>待点击</span></button>
        <button class="beat-btn" data-beat="2" type="button"><span class="bn">B3</span><span>四步变</span></button>
        <button class="beat-btn" data-beat="3" type="button"><span class="bn">B4</span><span>慢吐字</span></button>
        <button class="beat-btn" data-beat="4" type="button"><span class="bn">B5</span><span>输入框</span></button>
        <button class="beat-btn" data-beat="5" type="button"><span class="bn">B6</span><span>思考</span></button>
      </div>
    </div>

    <div class="ctrl-group">
      <span class="rail-label">光学胶囊材质 · 实时切换</span>
      <div class="seg-wrap seg-grid-3" id="capStyleCtrl">
        <button class="seg-btn on" data-cap="wireframe" type="button"><span class="sample">⬭</span><span>光学线稿</span></button>
        <button class="seg-btn" data-cap="smoked" type="button"><span class="sample">◐</span><span>烟熏玻璃</span></button>
        <button class="seg-btn" data-cap="signal" type="button"><span class="sample">◈</span><span>微光信号</span></button>
      </div>
    </div>

    <div class="ctrl-group">
      <span class="rail-label">字体气质方案 · 实时对比</span>
      <div class="seg-wrap seg-grid-2" id="fontCtrl">
        <button class="seg-btn on" data-font="swiss" type="button">
          <span class="sample" style="font-family:'Hiragino Sans GB','PingFang SC',sans-serif;font-weight:300">冬青极简</span>
          <span>SF Mono × 冬青</span>
        </button>
        <button class="seg-btn" data-font="editorial" type="button">
          <span class="sample" style="font-family:'Songti SC','Hiragino Mincho ProN',serif">刊物宋体</span>
          <span>PT Mono × 宋体</span>
        </button>
        <button class="seg-btn" data-font="geek" type="button">
          <span class="sample" style="font-family:'PT Mono','Courier New',monospace">机械等宽</span>
          <span>等宽 × 细黑</span>
        </button>
        <button class="seg-btn" data-font="warm" type="button">
          <span class="sample" style="font-family:'Hiragino Maru Gothic ProN',sans-serif">温润圆黑</span>
          <span>SF Mono × 圆体</span>
        </button>
      </div>
    </div>

    <div class="ctrl-group">
      <span class="rail-label">全片分幕导航</span>
      <div class="scene-nav" id="sceneNav"></div>
    </div>

    <div class="note-card">
      <h3 id="noteTitle"></h3>
      <p id="noteBody"></p>
    </div>

    <div class="kbd-hint">← / → 切幕 · 1–6 首屏分镜 · H 纯净模式 · 空格自动演示</div>
  `

  const reopenBtn = document.createElement('button')
  reopenBtn.className = 'rail-reopen-btn'
  reopenBtn.id = 'btnShowRail'
  reopenBtn.type = 'button'
  reopenBtn.title = '展开控制台 (H)'
  reopenBtn.textContent = '展开控制台'

  shell.append(rail, reopenBtn)

  const railTitle = rail.querySelector('#railTitle') as HTMLElement
  const btnHideRail = rail.querySelector('#btnHideRail') as HTMLButtonElement
  const btnAuto = rail.querySelector('#btnAuto') as HTMLButtonElement
  const btnReplay = rail.querySelector('#btnReplay') as HTMLButtonElement
  const railImportBtn = rail.querySelector('#railImportBtn') as HTMLButtonElement
  const railExportBtn = rail.querySelector('#railExportBtn') as HTMLButtonElement
  const sceneNav = rail.querySelector('#sceneNav') as HTMLElement
  const noteTitle = rail.querySelector('#noteTitle') as HTMLElement
  const noteBody = rail.querySelector('#noteBody') as HTMLElement
  const beatBtns = [...rail.querySelectorAll('.beat-btn')] as HTMLButtonElement[]

  const setCleanMode = (clean: boolean) => shell.classList.toggle('clean-mode', clean)
  btnHideRail.onclick = () => setCleanMode(true)
  reopenBtn.onclick = () => setCleanMode(false)
  btnAuto.onclick = () => app.toggleAuto()
  btnReplay.onclick = () => app.replay()
  railImportBtn.onclick = () => app.triggerImport()
  railExportBtn.onclick = () => app.exportJson()

  beatBtns.forEach((btn) => {
    btn.onclick = () => app.goTo(0, Number(btn.dataset.beat))
  })

  rail.querySelectorAll<HTMLButtonElement>('#capStyleCtrl .seg-btn').forEach((b) => {
    b.onclick = () => themeStore.setCapsuleStyle(b.dataset.cap as CapsuleStyle)
  })
  rail.querySelectorAll<HTMLButtonElement>('#fontCtrl .seg-btn').forEach((b) => {
    b.onclick = () => themeStore.setFontPreset(b.dataset.font as FontPreset)
  })

  const syncTheme = () => {
    const st = themeStore.get()
    rail.querySelectorAll<HTMLButtonElement>('#capStyleCtrl .seg-btn').forEach((b) => {
      b.classList.toggle('on', b.dataset.cap === st.capsuleStyle)
    })
    rail.querySelectorAll<HTMLButtonElement>('#fontCtrl .seg-btn').forEach((b) => {
      b.classList.toggle('on', b.dataset.font === st.fontPreset)
    })
  }
  const unsubTheme = themeStore.subscribe(syncTheme)
  syncTheme()

  let renderedCount = -1
  let navBtns: HTMLButtonElement[] = []

  const syncState = (st: AppSnapshot) => {
    railTitle.textContent = `Capsule ${st.capsule.year}`
    btnAuto.textContent = st.autoDemo ? '⏸ 暂停自动演示' : '▶ 全程自动演示'
    beatBtns.forEach((btn) => btn.classList.toggle('on', Number(btn.dataset.beat) === st.activeBeat))

    if (renderedCount !== st.scenes.length) {
      renderedCount = st.scenes.length
      sceneNav.innerHTML = ''
      navBtns = st.scenes.map((sc) => {
        const b = document.createElement('button')
        b.className = 'scene-btn'
        b.type = 'button'
        const num = String(sc.index + 1).padStart(2, '0')
        b.innerHTML = `<span class="num">${num}</span><span class="name"></span><span class="tag"></span>`
        b.querySelector('.name')!.textContent = sc.navName
        b.querySelector('.tag')!.textContent = sc.tag
        b.onclick = () => app.goTo(sc.index)
        sceneNav.appendChild(b)
        return b
      })
    }

    navBtns.forEach((b, i) => b.classList.toggle('on', i === st.currentIndex))
    const active = st.scenes[st.currentIndex]
    if (active) {
      noteTitle.textContent = `${String(active.index + 1).padStart(2, '0')} · ${active.navName}`
      noteBody.textContent = active.note
    }
  }

  const unsubApp = app.subscribe(syncState)
  syncState(app.getState())

  if (new URLSearchParams(location.search).get('clean') === '1') {
    setCleanMode(true)
  }

  const onStudioKeydown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || app.isModalOpen()) return
    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault()
      setCleanMode(!shell.classList.contains('clean-mode'))
    } else if (e.key === ' ') {
      if (document.activeElement?.tagName === 'BUTTON') return
      e.preventDefault()
      app.toggleAuto()
    } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
      e.preventDefault()
      app.goTo(0, Number(e.key) - 1)
    }
  }
  document.addEventListener('keydown', onStudioKeydown)

  return () => {
    document.removeEventListener('keydown', onStudioKeydown)
    unsubApp()
    unsubTheme()
    spacer.remove()
    rail.remove()
    reopenBtn.remove()
    shell.classList.remove('studio-enabled', 'clean-mode')
  }
}
