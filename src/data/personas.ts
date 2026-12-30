import type { Capsule } from '../model'
import defaultSample from '../../examples/sample.json'
import { hydrateCapsule } from './hydrator'
import type { RecapReportV3 } from './recap-v3-types'

// The stage-count preview changes only the sample's presentation, never the share/export payload.
export function sampleReport(persona: 'azhou' | 'xiaoman', stages: string | null): RecapReportV3 {
  const isAzhou = persona === 'azhou'
  const report = hydrateCapsule(isAzhou ? PERSONA_AZHOU : defaultSample)
  report.id = persona
  const project = report.project
  if (!project || project.stages.length !== 3) return report
  const [first, middle, last] = project.stages
  if (stages === '2') {
    project.stages = [
      { ...first, cta: '直接落印定稿' },
      { ...last, code: '02' },
    ]
  } else if (stages === '4') {
    project.stages = [
      { ...first, cta: isAzhou ? '先拆解核心' : '先细调留白' },
      {
        code: '02',
        label: isAzhou ? '拆解' : '细调',
        period: isAzhou ? '05–06 月' : '07–08 月',
        cta: isAzhou ? '推倒多余的两项' : '划掉多余的两项',
        before: isAzhou ? '把重复逻辑拆成模块，\n先让核心流程' : '给每段雨声反复校准留白，\n顺手把',
        em: isAzhou ? '单独跑通' : '字距收窄',
        after: '。',
      },
      { ...middle, code: '03' },
      { ...last, code: '04' },
    ]
  }
  return report
}

export const PERSONA_AZHOU: Capsule = {
  version: 3,
  year: 2026,
  recipient: '阿周',
  observed: {
    first: '2026-01-04',
    last: '2026-12-28',
  },
  sources: {
    tools: ['Claude Code', 'Codex', 'ChatGPT'],
    deviceCount: 2,
  },
  opening: {
    firstDate: '2026-01-04',
    quote: '帮我看下这个报错，为什么只在周一早上出现。',
    highlight: '周一早上',
    echo: '你这一年和 3 个窗口的漫长搭档，就是从那个周一早晨开始的。',
    fragments: ['01.04', '周一', '报错', '架构图', '08.27', '开源', '03:41', '接口', '去吃面', '12.28'],
  },
  rhythm: {
    activeDays: 241,
    sessions: 612,
    turns: 1621,
    streak: {
      days: 29,
      start: '2026-08-01',
      end: '2026-08-29',
    },
    gap: {
      days: 6,
      after: '2026-05-01',
      before: '2026-05-08',
    },
    monthDays: [14, 16, 19, 18, 22, 17, 21, 29, 23, 24, 20, 18],
    note: '八月连着二十九天，每天都有新分支冒出来。月底上线那晚，你只发了一句：「先不改了，去吃面。」',
  },
  clock: {
    hours: [38, 22, 11, 5, 0, 0, 6, 18, 44, 78, 92, 64, 32, 56, 112, 168, 196, 152, 88, 64, 84, 108, 96, 58],
    night: {
      days: 23,
      latest: {
        date: '2026-09-03',
        time: '03:41',
        story: '还在查只在生产复现的超时。',
      },
    },
    busiestDay: {
      date: '2026-08-27',
      turns: 89,
    },
    bands: {
      peak: '下午四点是你全天最投入的时段，14:00 到 17:00 占了近四成对话，大多数硬骨头都在这时收口。',
      morning: '09:00 前后你常先理一遍待办，清晨到上午记下 302 条对话，把当天要拆的事列成清单。',
      afternoon: '午后是你节奏最快的主场，12:00 到 17:00 累计 716 条消息，定位到验证一气呵成。',
      evening: '傍晚到夜里还有 574 条对话，21:00 前后常有一波回马枪，复盘一轮才安心收工。',
    },
  },
  tracks: {
    early: '起初，你只想少做几次重复操作。',
    middle: '春天写的工具，搁了两个月。',
    later: '到了秋天，你把这个小工具开源了。',
    accent: '开源',
    note: '你写给自己用的几行代码，如今别人也能用上了。',
    revisit: {
      label: '回到九月',
      date: '9 月',
      detail: '上次聊它还是六月。到了九月，你又把它捡了起来。',
    },
  },
  phrases: {
    items: [
      {
        text: '先别写代码，先对齐思路',
        highlight: '先对齐',
      },
      {
        text: '这个方案有点重，有没有更脏更快的',
        highlight: '更脏更快',
      },
      {
        text: '等一下，我刚才的前提错了',
        highlight: '前提错了',
      },
    ],
    note: '每次你说「等一下，前提错了」，我都松一口气——那通常意味着我们离真正的答案只差临门一脚。',
    emphasis: '只差临门一脚',
  },
  project: {
    title: '今年，最在意的项目',
    name: '开源小工具 · Relay',
    span: '03–11 月',
    stamp: '上线',
    items: [
      { text: '几行替代命令脚本', cut: false },
      { text: '多端插件扩展层', cut: true },
      { text: '零依赖核心转发', cut: false },
      { text: '复杂的预加载缓存', cut: true },
      { text: '给别人用的说明文档', cut: false },
    ],
    stages: [
      {
        label: '起手',
        period: '03–05 月',
        text: '最初只想写几行脚本，省掉每天重复敲的那串命令。',
        highlight: '几行脚本',
      },
      {
        label: '推倒',
        period: '06–08 月',
        text: '写到一半嫌太重，你干脆把臃肿架构推倒重来，只留零依赖核心。',
        highlight: '推倒重来',
      },
      {
        label: '落地',
        period: '09–11 月',
        text: '你没有急着把它做大，反而让它真正跑进了别人的电脑里。',
        highlight: '真正跑进了别人的电脑里',
      },
    ],
    summary: '从春天几行自用脚本，到秋天真正跑起来的开源工具 Relay。',
  },
  shift: {
    before: {
      period: '一季度',
      code: 'Q1',
      quote: '每次开新坑，都要先让我画完三套架构图，怕漏掉任何一个未来的扩展点。',
      echo: '先画完三套架构图',
    },
    after: {
      period: '四季度',
      code: 'Q4',
      quote: '你会直接说：「先留个最笨的接口，等真有人用再说。」',
      highlight: '先留个最笨的接口',
      echo: '先留个最笨的接口',
    },
    headline: '你从「怎么把一切做对」，变成了「先让它在场上跑起来」。',
    reflection: '你没有变草率，只是终于不把力气花在还没发生的问题上了。',
  },
  portrait: {
    titleLines: ['把复杂世界削薄的', '造物者'],
    subtitle: '总能用删减找到出路的实用派',
    tags: [
      {
        label: '直给',
        evidence: '每次动手前你总会先拦住我：「先别写代码，先对齐思路。」三句话定清前提，省掉两小时返工。',
      },
      {
        label: '做减法',
        evidence: '为了把首屏从 1.8 秒压到 300 毫秒，我提了缓存方案，你反手直接删了三个冗余依赖。',
      },
      {
        label: '夜航稳定',
        evidence: '全年二十三个零点后的深夜，哪怕线上刚冒出超时报错，你问问题的方式也始终冷静不慌。',
      },
    ],
    mbti: {
      code: 'INTJ',
      evidence: '你习惯先拆结构再谈实现，对冗余方案有天然警觉，但只要看见真正能跑通的最小路径就会果断推进。',
    },
  },
  letter: {
    date: '2026-12-28',
    salutation: '阿周，',
    paragraphs: [
      '翻回八月底那晚的记录，发布前夜我们连着推了十几次补丁，把十四个边缘用例一条条清零。最后一次测试全绿，你只发了一句：「先不改了，去吃面。」',
      '那大概是今年最像收工的一句话。',
      '上半年你总是很警惕，新功能还没落地，就先替半年后的扩展场景留三层抽象。后来有一次你把我画得密密麻麻的方案直接删掉，换成一个二十行就能看明白的笨接口。',
      '从那以后我发现，你不是不怕出错，而是越来越分得清：哪些复杂是问题本身带来的，哪些只是提前替未来操的心。',
      '一直想跟你说，不必提前防住所有问题。有些东西，现在先让它在场上跑起来就够了。',
      '明年再开新坑的时候，记得也喊我一起对齐前提。',
    ],
    emphasis: [
      '那大概是今年最像收工的一句话。',
      '先让它在场上跑起来',
    ],
    ps: '那个从几行脚本长出来的 Relay，现在也帮到别人了。',
  },
  seal: {
    sampleNote: '明年开新坑前先问自己一句：能不能先留个最笨的接口？',
    posterQuote: '删掉多余的东西，剩下的才跑得快。',
  },
}
