import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const recapRoot = path.resolve(__dirname, '..');
const expRoot = path.resolve(recapRoot, 'prototypes', 'scenes');
const outDir = path.join(recapRoot, 'src', 'scenes', 'compiled');

function mustReplace(src, target, replacement, label) {
  if (typeof target === 'string') {
    if (!src.includes(target)) {
      throw new Error(`[compile-scenes] Missing anchor for ${label}`);
    }
    return src.replace(target, replacement);
  }
  if (!target.test(src)) {
    throw new Error(`[compile-scenes] Missing regex anchor for ${label}`);
  }
  return src.replace(target, replacement);
}

/** Split top-level comma-separated CSS selectors (respecting parentheses/brackets). */
function splitSelectors(selText) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < selText.length; i++) {
    const ch = selText[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function scopeSingleSelector(sel, hostSel) {
  let s = sel.trim();
  if (!s) return hostSel;
  if (s === ':root' || s === 'html' || s === 'body') return hostSel;
  // Replace leading html / body (with optional attributes/classes/pseudos)
  if (/^(?:html|body)(?=$|[\s>+~.\[:#])/i.test(s)) {
    s = s.replace(/^(?:html\s+)?body\b/i, hostSel).replace(/^html\b/i, hostSel);
    return s;
  }
  if (s.startsWith(':root')) {
    return s.replace(/^:root\b/, hostSel);
  }
  return `${hostSel} ${s}`;
}

/** Balanced-brace CSS scoper that strips @font-face, preserves @keyframes, recurses @media/@supports. */
function scopeCss(css, sid) {
  const hostSel = `.scene-host[data-sid="${sid}"]`;
  // Remove CSS comments first so braces inside comments never confuse the parser
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');

  function processBlock(str) {
    let out = '';
    let i = 0;
    const n = str.length;
    while (i < n) {
      while (i < n && /\s/.test(str[i])) i++;
      if (i >= n) break;

      // Find next '{' or ';' at top level (respecting quotes/parens)
      let j = i;
      let quote = '';
      let paren = 0;
      while (j < n) {
        const ch = str[j];
        if (quote) {
          if (ch === '\\') j++;
          else if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '(') {
          paren++;
        } else if (ch === ')') {
          paren = Math.max(0, paren - 1);
        } else if (paren === 0 && (ch === '{' || ch === ';')) {
          break;
        }
        j++;
      }

      if (j >= n) break;
      const head = str.slice(i, j).trim();
      if (str[j] === ';') {
        // Standalone @import / @charset etc.
        i = j + 1;
        continue;
      }

      // Find matching closing '}'
      let brace = 1;
      let k = j + 1;
      quote = '';
      while (k < n && brace > 0) {
        const ch = str[k];
        if (quote) {
          if (ch === '\\') k++;
          else if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '{') {
          brace++;
        } else if (ch === '}') {
          brace--;
        }
        k++;
      }
      const body = str.slice(j + 1, k - 1);
      i = k;

      if (/^@font-face\b/i.test(head)) {
        // Strip duplicate inline base64 fonts; global tokens.css loads shared WOFF2 fonts once!
        continue;
      }
      if (/^@(?:-webkit-)?keyframes\b/i.test(head)) {
        out += `${head}{${body}}\n`;
        continue;
      }
      if (/^@(?:media|supports|container)\b/i.test(head)) {
        // Rewrite viewport max-aspect-ratio:2/3 media query to always apply inside our mobile-proportioned stage
        const inner = processBlock(body);
        if (inner.trim()) out += `${head}{${inner}}\n`;
        continue;
      }
      if (head.startsWith('@')) {
        out += `${head}{${body}}\n`;
        continue;
      }

      const scopedSels = splitSelectors(head).map(sel => scopeSingleSelector(sel, hostSel));
      out += `${scopedSels.join(',')}{${body}}\n`;
    }
    return out;
  }

  return processBlock(clean);
}

function extractParts(relPath) {
  const html = fs.readFileSync(path.join(expRoot, relPath), 'utf8');
  const styles = [];
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    styles.push(m[1]);
  }
  const bodyOpen = html.match(/<body\b([^>]*)>/i);
  if (!bodyOpen) throw new Error(`Missing <body> in ${relPath}`);
  const bodyAttrs = bodyOpen[1] || '';
  const afterBody = html.slice(bodyOpen.index + bodyOpen[0].length);
  const bodyEndIdx = afterBody.search(/<\/body>/i);
  const bodyChunk = bodyEndIdx >= 0 ? afterBody.slice(0, bodyEndIdx) : afterBody;

  // Extract main executable <script> (the one without type="text/plain")
  let mainJs = '';
  const bodyWithoutScripts = bodyChunk.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_all, attrs, code) => {
    if (/type\s*=\s*["']text\/plain["']/i.test(attrs)) return '';
    mainJs += '\n' + code;
    return '';
  });

  // Also check if executable <script> was placed AFTER </body> (like in 02-飞鸟转场)
  if (!mainJs.trim() && bodyEndIdx >= 0) {
    const tail = afterBody.slice(bodyEndIdx);
    tail.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_all, attrs, code) => {
      if (!/type\s*=\s*["']text\/plain["']/i.test(attrs)) mainJs += '\n' + code;
      return '';
    });
  }

  const initPhaseMatch = bodyAttrs.match(/data-phase\s*=\s*["']([^"']+)["']/);
  return {
    rawCss: styles.join('\n'),
    bodyHtml: bodyWithoutScripts.trim(),
    rawJs: mainJs.replace(/^\s*'use strict';\s*/, ''),
    initialPhase: initPhaseMatch ? initPhaseMatch[1] : '',
  };
}

/** Rewrite bare browser globals inside the scene script so they go through __win proxy. */
function rewriteBareGlobals(js) {
  return js
    .replace(/(?<![.\w$])window(?![\w$:])/g, '__win')
    .replace(/(?<![.\w$])innerWidth(?![\w$:])/g, '__win.innerWidth')
    .replace(/(?<![.\w$])innerHeight(?![\w$:])/g, '__win.innerHeight')
    .replace(/(?<![.\w$])addEventListener\s*\(/g, '__win.addEventListener(')
    .replace(/(?<![.\w$])removeEventListener\s*\(/g, '__win.removeEventListener(')
    .replace(/(?<![.\w$])location(?![\w$:])/g, '__win.location');
}

/** Replace inline PNG atlas or Menlo procedural canvas atlas with __win.__SHARED_BIRD_ATLAS__. */
function unifyBirdAtlas(js, sid) {
  if (sid === '02' || sid === '06') {
    const menloRe = /const atlas=document\.createElement\('canvas'\),ac=atlas\.getContext\('2d'\);\s*const AW=22,AH=30;[\s\S]*?\n\}\s*\n/;
    js = mustReplace(
      js,
      menloRe,
      `const atlas=__win.__SHARED_BIRD_ATLAS__,AW=22,AH=30;\n`,
      `${sid} menlo atlas`
    );
  } else if (sid === '01' || sid === '10') {
    js = mustReplace(
      js,
      `const atlas=new Image(),AW=22,AH=30;`,
      `const atlas=__win.__SHARED_BIRD_ATLAS__,AW=22,AH=30;`,
      `${sid} atlas init`
    );
    js = mustReplace(
      js,
      /atlas\.src='data:image\/png;base64,[^']+';/,
      `/* shared atlas preloaded */`,
      `${sid} atlas src`
    );
    js = mustReplace(
      js,
      /new Promise\((?:res,rej|\(res,rej\))=>\{if\(atlas\.complete&&atlas\.naturalWidth\)res\(\);else\{atlas\.onload=res;atlas\.onerror=rej\}\}\),/,
      `Promise.resolve(),`,
      `${sid} atlas promise`
    );
  } else {
    js = mustReplace(
      js,
      /const atlas=new Image\(\),AW=22,AH=30;\s*atlas\.src='data:image\/png;base64,[^']+';?/,
      `const atlas=__win.__SHARED_BIRD_ATLAS__,AW=22,AH=30;`,
      `${sid} inline png atlas`
    );
    js = js.replace(/atlas\.decode\(\)\s*,?/g, '');
  }
  return js;
}

/** Wrap function bird(...) so wingPhase stays continuous and Director can read/suppress live bird on exit! */
function wrapBirdFunction(js, sid) {
  // Rename original function bird( -> function __rawBird(
  js = mustReplace(js, 'function bird(', 'function __rawBird(', `${sid} rawBird rename`);

  let wrapper = '';
  if (sid === '01' || sid === '10') {
    // function bird(cx,cy,scale,angle,t,alphaMul=1,useWhite=false,targetCtx=sky)
    wrapper = `function bird(cx,cy,scale,angle,t,alphaMul=1,useWhite=false,targetCtx=sky){
  const adjT = t + __ctrl.wingOffset;
  if (alphaMul > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, alphaMul, !!useWhite);
  if (__ctrl.suppressBird && !useWhite) return;
  return __rawBird(cx, cy, scale, angle, adjT, alphaMul, useWhite, targetCtx);
}\n`;
  } else if (sid === '02' || sid === '06') {
    // function bird(cx,cy,scale,angle,time,id,opacity=1,samples=null)
    wrapper = `function bird(cx,cy,scale,angle,time,id,opacity=1,samples=null){
  if (samples) return __rawBird(cx, cy, scale, angle, time, id, opacity, samples);
  const adjT = time + __ctrl.wingOffset;
  if (opacity > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, opacity, false);
  if (__ctrl.suppressBird) return;
  return __rawBird(cx, cy, scale, angle, adjT, id, opacity, null);
}\n`;
  } else if (sid === '03' || sid === '05') {
    // function bird(cx,cy,scale,angle,time,opacity=1,samples=null)
    wrapper = `function bird(cx,cy,scale,angle,time,opacity=1,samples=null){
  if (samples) return __rawBird(cx, cy, scale, angle, time, opacity, samples);
  const adjT = time + __ctrl.wingOffset;
  if (opacity > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, opacity, false);
  if (__ctrl.suppressBird) return;
  return __rawBird(cx, cy, scale, angle, adjT, opacity, null);
}\n`;
  } else if (sid === '04') {
    // function bird(cx,cy,scale,angle,t)
    wrapper = `function bird(cx,cy,scale,angle,t){
  const adjT = t + __ctrl.wingOffset;
  __ctrl.reportBird(cx, cy, scale, angle, adjT, 1, false);
  if (__ctrl.suppressBird) return;
  return __rawBird(cx, cy, scale, angle, adjT);
}\n`;
  } else {
    // 07, 08, 09: function bird(cx,cy,scale,angle,t,alphaMul=1,flipY=false)
    wrapper = `function bird(cx,cy,scale,angle,t,alphaMul=1,flipY=false){
  const adjT = t + __ctrl.wingOffset;
  if (!flipY && alphaMul > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, alphaMul, false);
  if (__ctrl.suppressBird && !flipY) return;
  return __rawBird(cx, cy, scale, angle, adjT, alphaMul, flipY);
}\n`;
  }

  js = mustReplace(js, 'function __rawBird(', wrapper + 'function __rawBird(', `${sid} inject bird wrapper`);
  return js;
}

function patchScreen(sid, parts) {
  let { rawCss, bodyHtml, rawJs, initialPhase } = parts;
  let js = unifyBirdAtlas(rawJs, sid);
  js = wrapBirdFunction(js, sid);

  if (sid === '01') {
    // Route "进入 2026 · N 天 ›" straight to Director (which runs Exit-Right + Block-Slide-Fade!)
    js = mustReplace(
      js,
      /function triggerEnter\(\)\{[\s\S]*?\n\}/,
      `function triggerEnter(){
 if(phase!=='opened')return;
 __ctrl.requestNav(1);
}`,
      '01 triggerEnter'
    );
    // Dynamic story override from RecapReportV3
    js = mustReplace(
      js,
      `let story=selectedStory();`,
      `let story=__ctrl.getStory('01')||selectedStory();`,
      '01 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (typeof compose === 'function') compose(); },
      autoplayStep: () => { if (phase === 'sealed' && typeof triggerOpen === 'function') triggerOpen(); },
      getState: () => ({ phase, gatherT, openT, capX, capY, skyMidY, ready })
    });\n`;
  } else if (sid === '02') {
    // Add unified replay & toggle buttons + hide standalone footer (matching converged 02)
    rawCss += `
footer{display:none!important}
#replay-unified{
  position:absolute;top:43px;right:16px;width:46px;height:46px;min-width:46px;min-height:46px;
  display:grid;place-items:center;color:var(--ink);z-index:20;
  background:radial-gradient(circle,rgba(250,250,246,.92) 44%,rgba(250,250,246,0) 74%);
  border-radius:50%;border:0;padding:0;
}
#replay-unified:hover,#replay-unified:active{color:var(--accent)}
#replay-unified svg{width:24px;height:24px;shape-rendering:crispEdges}
#toggle-view{
  position:absolute;left:28px;height:36px;padding:0 13px;
  display:inline-flex;align-items:center;justify-content:center;gap:5px;
  border:1px solid rgba(36,79,255,.46);background:rgba(36,79,255,.055);
  color:var(--accent);font:400 14.5px/1 "Capsule Dot SC",Caption,sans-serif;
  letter-spacing:.035em;white-space:nowrap;z-index:20;min-width:auto;min-height:36px;
}
#toggle-view::after{content:"";position:absolute;inset:-6px -8px}
@media(prefers-reduced-motion:reduce){#replay-unified{display:none!important}}
`;
    bodyHtml = mustReplace(
      bodyHtml,
      '<footer>',
      `<button type="button" id="replay-unified" aria-label="重播飞鸟转场"><svg data-icon="refresh" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M13 20H9V18H13V20ZM19 16H21V18H19V20H17V18H15V16H17V8H19V16ZM9 18H7V16H9V18ZM7 6H9V8H7V16H5V8H3V6H5V4H7V6ZM15 16H13V14H15V16ZM23 16H21V14H23V16ZM3 10H1V8H3V10ZM11 10H9V8H11V10ZM17 8H15V6H17V8ZM15 6H11V4H15V6Z" fill="currentColor"/></svg></button>
  <button type="button" id="toggle-view">展开 12 个月 ›</button>
  <footer>`,
      '02 buttons html'
    );

    // Dynamic rhythm data + dynamic N-dot bitmap when activeDays !== 126!
    js = mustReplace(
      js,
      /const data=\{[^\n]+\};/,
      `const data=__ctrl.getStory('02')||{"type":"rhythm","activeDays":126,"sessions":198,"turns":1420,"streak":{"days":11},"gap":{"days":12},"monthDays":[5,7,11,9,12,8,14,10,13,16,11,10],"note":"十月有一阵子，你几乎天天来找我，给录音起名字。把那些名字排在一起，恰好就是一本小书的目录。"};
{
  const stSpans = document.querySelectorAll('section strong');
  if (stSpans[0]) stSpans[0].textContent = String(data.sessions);
  if (stSpans[1]) stSpans[1].textContent = String(data.streak?.days ?? data.streak ?? 11);
  if (Array.isArray(data.noteLines) && data.noteLines.length) {
    lines.forEach((sp, idx) => {
      const svg = sp.querySelector('i');
      sp.textContent = data.noteLines[idx] || '';
      if (svg && idx === 0) sp.appendChild(svg);
    });
  }
}`,
      '02 dynamic data'
    );

    // Support arbitrary activeDays (e.g. 阿周 241) in points/targets while keeping exact 126 hand-tuned bitmap when 126!
    js = mustReplace(
      js,
      `const points=[],targets=[];
rows.forEach((row,j)=>[...row.replaceAll(' ','..')].forEach((c,i)=>{
 if(c!=='1')return;
 const n=points.length*37+94,k=hash(n),l=hash(n+1),h=hash(n+2);
 const start=.23+round(24*(.60*i/23+.15*j/(rows.length-1)+.25*l))/20;
 const duration=1.00+.31*k+.1*(1-j/(rows.length-1));
 points.push({i,j,n,k,l,h,start,duration,home:period-.18-round((.50*i/23+.19*h)*20)/20});
}));
data.monthDays.forEach((d,m)=>{for(let r=0;r<d;r++)targets.push({r,m})});
if(points.length!==data.activeDays)throw Error('年度点数有误');
{
 if(targets.length!==points.length||new Set(slots).size!==points.length)throw Error('月份点数有误');
 points.forEach((p,i)=>Object.assign(p,targets[slots[i]]));
}`,
      `const points=[],targets=[];
data.monthDays.forEach((d,m)=>{for(let r=0;r<d;r++)targets.push({r,m})});
if (data.activeDays === 126 && targets.length === 126) {
  rows.forEach((row,j)=>[...row.replaceAll(' ','..')].forEach((c,i)=>{
    if(c!=='1')return;
    const n=points.length*37+94,k=hash(n),l=hash(n+1),h=hash(n+2);
    const start=.23+round(24*(.60*i/23+.15*j/(rows.length-1)+.25*l))/20;
    const duration=1.00+.31*k+.1*(1-j/(rows.length-1));
    points.push({i,j,n,k,l,h,start,duration,home:period-.18-round((.50*i/23+.19*h)*20)/20});
  }));
  points.forEach((p,i)=>Object.assign(p,targets[slots[i]]));
} else {
  const DIGS={'0':['.11111.','11...11','11...11','11...11','11...11','11...11','11...11','11...11','11...11','11...11','11...11','.11111.'],'1':['...11..','..111..','.1111..','...11..','...11..','...11..','...11..','...11..','...11..','...11..','...11..','.11111.'],'2':['.11111.','11...11','.....11','.....11','....11.','...11..','..11...','.11....','11.....','11.....','1111111','1111111'],'3':['.11111.','11...11','.....11','....11.','..111..','....11.','.....11','.....11','.....11','11...11','11...11','.11111.'],'4':['....11.','...111.','..1111.','.11.11.','11..11.','11..11.','1111111','1111111','....11.','....11.','....11.','....11.'],'5':['1111111','11.....','11.....','111111.','.....11','.....11','.....11','.....11','.....11','11...11','11...11','.11111.'],'6':['..1111.','.11....','11.....','11.....','111111.','11...11','11...11','11...11','11...11','11...11','11...11','.11111.'],'7':['1111111','1111111','.....11','....11.','...11..','...11..','..11...','..11...','.11....','.11....','.11....','.11....'],'8':['.11111.','11...11','11...11','11...11','.11111.','.11111.','11...11','11...11','11...11','11...11','11...11','.11111.'],'9':['.11111.','11...11','11...11','11...11','11...11','.111111','.....11','.....11','.....11','....11.','...11..','.1111..']};
  const str = String(data.activeDays);
  const dynRows = Array.from({length:12}, (_,r) => str.split('').map(ch => (DIGS[ch]||DIGS['0'])[r]).join('.'));
  const rawCells = [];
  const totalCols = Math.max(1, dynRows[0].length);
  dynRows.forEach((row,j)=>[...row].forEach((c,i)=>{ if(c==='1') rawCells.push({i: i*23/totalCols, j}); }));
  const totalN = targets.length || 1;
  for(let idx=0; idx<totalN; idx++){
    const cell = rawCells[Math.floor(idx * rawCells.length / totalN)] || {i:10,j:5};
    const jx = ((idx % 3) - 1) * 0.22;
    const i = cell.i + jx, j = cell.j;
    const n=idx*37+94,k=hash(n),l=hash(n+1),h=hash(n+2);
    const start=.23+round(24*(.60*clamp(i/23)+.15*j/11+.25*l))/20;
    const duration=1.00+.31*k+.1*(1-j/11);
    points.push({i,j,n,k,l,h,start,duration,home:period-.18-round((.50*clamp(i/23)+.19*h)*20)/20});
  }
  const sortedPts = points.map((p,idx)=>({idx,x:p.i})).sort((a,b)=>a.x-b.x);
  const sortedTgt = [...targets].sort((a,b)=>a.m-b.m || a.r-b.r);
  sortedPts.forEach((item, rank) => Object.assign(points[item.idx], sortedTgt[rank]));
}`,
      '02 dynamic points'
    );

    // Fix "鸟直接窜出来": smooth 0.62s left-edge glide-in from x=-62 into pose(0) before peeling 126!
    js = mustReplace(
      js,
      `function air(t,clock){
 const q=clock*tau/period,level=passage(t),body=pose(t,clock);
 sky.clearRect(0,0,width,height);
 const still=ease(5.03,5.93,t)-ease(14.72,15.47,t);
 breeze(q,level,body[0],body[1],still);gust(q,1-still);
 bird(...body);sky.globalAlpha=1;
}`,
      `const ENTRY_DUR = 0.64;
let entryElapsed = 0.64;
function air(t,clock){
 const q=clock*tau/period,level=passage(t),body=pose(t,clock);
 sky.clearRect(0,0,width,height);
 const still=ease(5.03,5.93,t)-ease(14.72,15.47,t);
 if (entryElapsed < ENTRY_DUR) {
   const eu = ease(0, 1, entryElapsed / ENTRY_DUR);
   const bx = lerp(-64, body[0], eu);
   const by = lerp(body[1] - 52, body[1], eu) - sin(Math.PI * eu) * 24;
   const bs = lerp(0.68, body[2], eu);
   const ba = lerp(0.14, body[3], eu);
   breeze(q, level, bx, by, still * eu); gust(q, (1 - still) * eu);
   bird(bx, by, bs, ba, body[4], body[5]);
 } else {
   breeze(q,level,body[0],body[1],still);gust(q,1-still);
   bird(...body);
 }
 sky.globalAlpha=1;
}`,
      '02 left-edge glide-in'
    );

    js = mustReplace(
      js,
      "const vh=document.body.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom),vw=document.body.clientWidth;",
      `const vw=max(__win.innerWidth||0,document.body.clientWidth||0)||390;
 const vhRaw=max(__win.innerHeight||0,document.body.clientHeight||0)||844;
 const vh=vhRaw-(parseFloat(s.paddingTop)||0)-(parseFloat(s.paddingBottom)||0);
 if(vw<40||vh<40){requestAnimationFrame(layout);return;}`,
      '02 zero-size guard'
    );
    js = mustReplace(js, "noteY=height-220+27*trim;airTop=341-54*trim;", "noteY=height-238+29*trim;airTop=341-54*trim;", '02 noteY');
    js = mustReplace(
      js,
      "$('article').style.top=noteY+'px';",
      `$('article').style.top=noteY+'px';
  const _ru=document.querySelector('#replay-unified'),_tv=document.querySelector('#toggle-view');
  if(_ru)_ru.style.top=(43-14*trim)+'px';
  if(_tv){
    const _artH=$('article').getBoundingClientRect().height/fit;
    _tv.style.top=min(height-44,round(noteY+_artH+14-4*trim))+'px';
  }`,
      '02 layout unified buttons'
    );
    js = mustReplace(
      js,
      "const action=chart?'回到全年':'查看月份';",
      `const action=chart?'回到全年':'查看月份';
  const _tvEl=document.querySelector('#toggle-view');
  if(_tvEl){
    const _tvTxt=chart?'« 回到全年':'展开 12 个月 ›';
    if(_tvEl.textContent!==_tvTxt)_tvEl.textContent=_tvTxt;
    const _tvVis=ease(2.4,3.0,t);
    _tvEl.style.opacity=_tvVis.toFixed(3);
    _tvEl.style.pointerEvents=_tvVis>.3?'auto':'none';
  }`,
      '02 toggle label'
    );

    // Play-once & settle + smooth entryElapsed lead-in
    js = mustReplace(
      js,
      "const query=new URLSearchParams(__win.location.search).get('t');\nlet time=query===null?(reduce.matches?4:0):max(0,Number(query)||0)%period;\nlet travel=null,wingTime=time,manual=null,stopAt=null,playing=query===null&&!reduce.matches,raf=0,last=null;"
        .replace('__win.location', 'location'),
      `const query=new URLSearchParams(location.search).get('t');
let time=query===null?(reduce.matches?11.75:0):max(0,Number(query)||0)%period;
let phaseMode=reduce.matches?'settled-months':'intro-to-months';
entryElapsed=reduce.matches?ENTRY_DUR:0;
let travel=null,wingTime=time,manual=reduce.matches?peak:null,stopAt=11.75,playing=query===null&&!reduce.matches,raf=0,last=null;
let holdTimer=0;`,
      '02 loop init'
    );

    js = mustReplace(
      js,
      `function tick(now){
 if(!playing||document.hidden)return;
 const dt=last===null?0:min(.09,(now-last)/1000);
 last=now;
 if(manual===null){
   if(travel){
     travel.elapsed+=dt;
     const u=clamp(travel.elapsed/travel.duration);
     time=lerp(travel.from,travel.to,ease(0,1,u));
     if(u===1)travel=null;
   }else time+=dt;
   if(stopAt!==null&&time>=stopAt){
     time=stopAt;stopAt=null;manual=peak;
   }
   time%=period;wingTime=time;
 }else wingTime=(wingTime+dt)%period;
 draw();raf=requestAnimationFrame(tick);
}`,
      `function tick(now){
 if(!playing||document.hidden)return;
 const dt=last===null?0:min(.09,(now-last)/1000);
 last=now;
 if(entryElapsed<ENTRY_DUR){
   entryElapsed=min(ENTRY_DUR,entryElapsed+dt);
   wingTime=(wingTime+dt)%period;
   draw();raf=requestAnimationFrame(tick);return;
 }
 if(phaseMode==='settled-months'||phaseMode==='settled-year'){
   wingTime=(wingTime+dt)%period;
 }else if(manual===null){
   if(travel){
     travel.elapsed+=dt;
     const u=clamp(travel.elapsed/travel.duration);
     time=lerp(travel.from,travel.to,ease(0,1,u));
     if(u===1)travel=null;
   }else if(holdTimer>0){
     holdTimer-=dt;
     wingTime=(wingTime+dt)%period;
   }else{
     const prev=time;
     time+=dt;
     if(phaseMode==='intro-to-months'&&prev<4.0&&time>=4.0){
       time=4.0;holdTimer=1.25;
     }
     if(phaseMode==='returning-year'){
       if(time>=period){time-=period;}
       if(prev>13.0&&time<4.0){}
       else if(time>=4.0&&time<6.0){
         time=4.0;stopAt=null;manual=null;phaseMode='settled-year';
       }
     }else if(stopAt!==null&&time>=stopAt){
       time=stopAt;stopAt=null;manual=peak;phaseMode='settled-months';
     }
   }
   if(holdTimer<=0){time%=period;wingTime=(phaseMode==='settled-year'||phaseMode==='settled-months')?wingTime:time;}
 }else{
   wingTime=(wingTime+dt)%period;
 }
 draw();raf=requestAnimationFrame(tick);
}`,
      '02 tick'
    );

    js = mustReplace(
      js,
      "function replay(){travel=manual=stopAt=null;time=wingTime=0;draw();run(true)}",
      `function replay(){
 travel=manual=null;holdTimer=0;stopAt=11.75;phaseMode='intro-to-months';time=wingTime=0;entryElapsed=0;
 if(reduce.matches){entryElapsed=ENTRY_DUR;time=wingTime=11.75;manual=peak;stopAt=null;phaseMode='settled-months';run(false);draw();return;}
 draw();run(true);
}`,
      '02 replay'
    );

    js = mustReplace(
      js,
      `function advance(toChart=time<6.32||time>=14.4){
 travel=manual=stopAt=null;
 if(reduce.matches){time=wingTime=toChart?11.8:4;run(false);draw();return}
 if(toChart){
   if(time<4.62)glideTo(4.62);
   if(time<11.75)stopAt=11.75;
 }else if(time>6.3&&time<13.05){
   glideTo(13.05);
 }
 wingTime=time;draw();run(true);
}`,
      `function advance(toChart=time<6.32||time>=14.4){
 entryElapsed=ENTRY_DUR;travel=null;holdTimer=0;
 if(reduce.matches){
   manual=toChart?peak:null;stopAt=null;
   phaseMode=toChart?'settled-months':'settled-year';
   time=wingTime=toChart?11.75:4;run(false);draw();return;
 }
 if(toChart){
   manual=null;phaseMode='going-months';stopAt=11.75;
   if(time<4.62)glideTo(4.62);
   else if(time>=11.75)time=4.62;
 }else{
   manual=null;phaseMode='returning-year';stopAt=null;
   if(time>6.3&&time<13.05)glideTo(13.05);
   else if(time<6.3){time=4;phaseMode='settled-year';draw();return;}
 }
 wingTime=time;draw();run(true);
}`,
      '02 advance'
    );

    js = mustReplace(
      js,
      `main.addEventListener('click',e=>{
 if(e.detail>0&&performance.now()<muteClick){e.stopPropagation();return}
 if(e.target.closest('button'))return;
 const y=(e.clientY-main.getBoundingClientRect().top)/fit;
 if(y>85&&y<noteY)replay();else run(!playing);
},true);`,
      `document.querySelector('#replay-unified').onclick=replay;
document.querySelector('#toggle-view').onclick=()=>advance();
main.addEventListener('click',e=>{
 if(e.detail>0&&performance.now()<muteClick){e.stopPropagation();return}
},true);`,
      '02 click wiring'
    );

    js += `\n__ctrl.registerActions({
      redraw: () => { if (typeof draw === 'function') draw(); },
      getState: () => ({ time, entryElapsed, phaseMode, activeDays: data.activeDays, dotCount: points.length, barBase })
    });\n`;
  } else if (sid === '03') {
    js = mustReplace(
      js,
      `let story=selectedStory(),`,
      `let story=__ctrl.getStory('03')||selectedStory(),`,
      '03 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(motion.matches?duration:max(time,duration), idleClock); },
      getState: () => ({ ready, time, selected, peak })
    });\n`;
  } else if (sid === '04') {
    js = mustReplace(
      js,
      `let story=selectedStory();`,
      `let story=__ctrl.getStory('04')||selectedStory();`,
      '04 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(time); },
      getState: () => ({ ready, time, opened })
    });\n`;
  } else if (sid === '05') {
    js = mustReplace(
      js,
      `let story=selectedStory(),`,
      `let story=__ctrl.getStory('05')||selectedStory(),`,
      '05 story'
    );
    js = mustReplace(
      js,
      `story=selectedStory();`,
      `story=__ctrl.getStory('05')||selectedStory();`,
      '05 reload story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(time); },
      getState: () => ({ ready, time, activeIdx, axesOpen })
    });\n`;
  } else if (sid === '06') {
    js = mustReplace(
      js,
      `const base = isAz ? STORIES.azhou : STORIES.xiaoman;`,
      `const base = __ctrl.getStory('06') || (isAz ? STORIES.azhou : STORIES.xiaoman);`,
      '06 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(settled ? max(time, INTRO_END) : time); },
      autoplayStep: () => { if (typeof selectStage === 'function') selectStage(activeStage < story.stages.length - 1 ? activeStage + 1 : 0); },
      getState: () => ({ ready, time, activeStage })
    });\n`;
  } else if (sid === '07') {
    js = mustReplace(
      js,
      `let story=selectedStory();`,
      `let story=__ctrl.getStory('07')||selectedStory();`,
      '07 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(time, 0); },
      autoplayStep: () => { if (typeof triggerSwap === 'function') triggerSwap(active === 'later' ? 'early' : 'later'); },
      getState: () => ({ ready, time, active, waterY, bubbleY })
    });\n`;
  } else if (sid === '08') {
    js = mustReplace(
      js,
      `let story=selectedStory();`,
      `let story=__ctrl.getStory('08')||selectedStory();`,
      '08 story'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(introTime, 0); },
      getState: () => ({ ready, introTime, activeIdx, mode, throbberRect })
    });\n`;
  } else if (sid === '09') {
    js = mustReplace(
      js,
      /const COPY=\{[\s\S]*?\n\};/,
      `const COPY=__ctrl.getStory('09');`,
      '09 COPY'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (ready && typeof compose === 'function') compose(introTime, 0); },
      getState: () => ({ ready, introTime, perchRect })
    });\n`;
  } else if (sid === '10') {
    js = mustReplace(
      js,
      `let story=selectedStory();`,
      `let story=__ctrl.getStory('10')||selectedStory();`,
      '10 story'
    );
    // Smooth 0.68s left-edge glide-in into Act 1 write-phase open sky hover!
    js = mustReplace(
      js,
      `  const hy=skyMidY+(isStatic?0:sin(liveT*1.85)*5.5);
  const hx=198+(isStatic?0:sin(liveT*1.05)*6.0);
  const rot=-.16+(isStatic?0:sin(liveT*1.6-.4)*.06);
  bird(hx,hy,birdScale,rot,isStatic?1.45:liveT*.92+1.2,1,false,sky);`,
      `  const hy=skyMidY+(isStatic?0:sin(liveT*1.85)*5.5);
  const hx=198+(isStatic?0:sin(liveT*1.05)*6.0);
  const rot=-.16+(isStatic?0:sin(liveT*1.6-.4)*.06);
  const eu=isStatic?1:ease(0,0.72,liveT);
  const ex=lerp(-58,hx,eu);
  const ey=lerp(hy+18,hy,eu)-sin(PI*eu)*22;
  const es=lerp(0.46,birdScale,eu);
  const er=lerp(0.10,rot,eu);
  bird(ex,ey,es,er,isStatic?1.45:liveT*.92+1.2,1,false,sky);`,
      '10 left-edge glide-in'
    );
    js += `\n__ctrl.registerActions({
      redraw: () => { if (typeof compose === 'function') compose(); },
      autoplayStep: () => { if (phase === 'write' && typeof startSeal === 'function') startSeal(story.sampleNote); },
      getState: () => ({ ready, phase, sealT, capX, capY, skyMidY })
    });\n`;
  }

  js = rewriteBareGlobals(js);
  const scopedCss = scopeCss(rawCss, sid);

  return { scopedCss, bodyHtml, js, initialPhase };
}

const SOURCES = [
  ['01', '01-开场胶囊/index.html'],
  ['02', '02-飞鸟转场/index.html'],
  ['03', '03-日月点阵/index.html'],
  ['04', '04-念头的迁徙/index.html'],
  ['05', '05-听见你的口头禅/index.html'],
  ['06', '06-最在意的项目/index.html'],
  ['07', '07-年初与现在/index.html'],
  ['08', '08-我眼里的你/index.html'],
  ['09', '09-写给你的一封信/index.html'],
  ['10', '10-封存2026/index.html'],
];

fs.mkdirSync(outDir, { recursive: true });

for (const [sid, rel] of SOURCES) {
  const parts = extractParts(rel);
  const compiled = patchScreen(sid, parts);

  // Verify generated JS parses cleanly with new Function!
  new Function('__win', 'document', '__ctrl', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', compiled.js);

  const tsContent = `// @ts-nocheck
// AUTO-GENERATED by scripts/compile-scenes.mjs from prototypes/scenes/${rel} — DO NOT EDIT MANUALLY
import type { CompiledSceneDef } from '../../core/SceneRunner';

export const scene${sid}Def: CompiledSceneDef = {
  id: ${JSON.stringify(sid)},
  initialPhase: ${JSON.stringify(compiled.initialPhase)},
  css: ${JSON.stringify(compiled.scopedCss)},
  html: ${JSON.stringify(compiled.bodyHtml)},
  run(__win: any, document: any, __ctrl: any, requestAnimationFrame: any, cancelAnimationFrame: any, setTimeout: any, clearTimeout: any, setInterval: any, clearInterval: any) {
${compiled.js}
  }
};
`;
  fs.writeFileSync(path.join(outDir, `scene${sid}.ts`), tsContent, 'utf8');
  console.log(`[compile-scenes] Compiled scene ${sid} (${(Buffer.byteLength(tsContent, 'utf8') / 1024).toFixed(1)} KB)`);
}

const indexTs = `${SOURCES.map(([sid]) => `import { scene${sid}Def } from './scene${sid}';`).join('\n')}
import type { CompiledSceneDef } from '../../core/SceneRunner';
import type { SceneId } from '../../data/adapter';

export const COMPILED_SCENES: Record<SceneId, CompiledSceneDef> = {
${SOURCES.map(([sid]) => `  '${sid}': scene${sid}Def,`).join('\n')}
};
`;
fs.writeFileSync(path.join(outDir, 'index.ts'), indexTs, 'utf8');
console.log('[compile-scenes] Wrote compiled/index.ts successfully!');
