# 开发与部署指南

本文档面向开发者、提示词作者与自行部署站点的用户。如果你只是想生成并查看自己的年度胶囊，请直接阅读 [README](../README.md)。

## 在仓库中从聊天生成内容

如果已克隆本仓库，可以跳过全局安装，直接让 Agent 在仓库根目录阅读 [capsule-recap/SKILL.md](../skills/capsule-recap/SKILL.md)。脚本需要 Node.js 22.13+。

> 请用 `/path/to/export` 中的聊天记录生成我的 2026 年度回顾，按技能说明将成品保存到 `local/2026/report.json`。

也可以要求 Agent「只重写 phrases，保持其他页不变」。脚本只做本地取证、统计和组装校验，不自动调用模型。采集约定见 [来源与采集](../skills/capsule-recap/references/collection.md)，操作和 JSON 片段见 [输入输出约定](../skills/capsule-recap/references/contract.md)。

| 板块 | 网页内容 / 独立 Prompt | 主要依据 |
| --- | --- | --- |
| 一、时间与相处坐标 | [相处刻度与十二个月](../skills/capsule-recap/prompts/rhythm.md) | 活跃日、会话、连续与空档、12 个月柱值 |
| | [生物钟与深夜时刻](../skills/capsule-recap/prompts/clock.md) | 24 小时分布、深夜、最密集的一天 |
| 二、协作默契与思维版图 | [注意力光谱](../skills/capsule-recap/prompts/seasons.md) | 3–4 个主题按月交叠与四季简短叙述 |
| | [你最常跟我说的话](../skills/capsule-recap/prompts/phrases.md) | 模型提炼 2–3 句高频表达与叙述展开 |
| | [反复推敲的话题](../skills/capsule-recap/prompts/deepest.md) | 同一会话、同一目标的实际跟进次数和分歧 |
| 三、人的变化与锋芒 | [今年最大的变化](../skills/capsule-recap/prompts/change.md) | 跨时间、跨话题观察思考方式、感受或与人相处的变化 |
| | [我眼里的你](../skills/capsule-recap/prompts/portrait.md) | 跨会话看兴趣和提问方式，点开形容词看依据，再用一个称呼凝练画像 |
| | [最想提醒你的话](../skills/capsule-recap/prompts/pushback.md) | 从不同处境里反复出现的取舍，写一句给本人的关心 |
| 四、给你的一封信 | [信件](../skills/capsule-recap/prompts/letter.md) | 从原始证据独立写信 |

展示顺序由 [order.json](../skills/capsule-recap/order.json) 指定，模块 ID 与位置无关。各页只消费同一份快照和元信息，互不读取成稿。审校用 `refs` 与 `data` 只留在私有片段中，组装时剥离。用 `node --test tests/recap.mjs` 可在没有前端依赖时单独测试内容工具。

默认 8 个内容章节，加上开场、信件与封存共 11 屏。[年度核心话题](../skills/capsule-recap/prompts/topics.md) 暂停生成；以后把 `topics` 加回顺序文件的目标位置即可。旧版 v2 的 `moments`、`trait`、`wish` 和 `unfinished` 仍可读取。

写作前用 `history.mjs <快照目录> --prepare <私有工作目录>` 一次生成年度统计和会话行号清单。Agent 通过 `cap history` 搜索授权来源的索引，或直接查清单内的 JSONL，按原始行号核对证据。组装时再独立读取快照校验。画像每个判断须能在至少两场独立对话中找到依据。

分享海报依次为年度全景（月度节律）、聊天生物钟（24 小时分布与深夜统计）、人物画像和摘录。生物钟与画像按对应章节生成。画像海报只展示称呼、形容词和可选总述，不展示 MBTI 猜测或标签依据。

整篇生成时，写信前先列一份私有的避重清单，标出前文讲过的故事、引语、判断和引用，包括标签展开后的内容。信件从原始对话另起笔，写相处中的感受，清单只用来检查重复。单独重写信件时可以提供这份清单，也可以直接从快照写。

## 开发与构建

使用 Node.js 22.13+ 或更新的 LTS 版本。

```sh
pnpm install
pnpm dev
pnpm build
pnpm test
pnpm test:browser
```

开发时可在仓库根目录用网页解析器校验本地报告，以下命令不会生成个人链接。

```sh
node --import tsx --input-type=module -e 'import {readFileSync} from "node:fs"; import {parseJson} from "./src/model.ts"; parseJson(readFileSync(process.argv[1], "utf8"))' local/2026/report.json
```

已有完整报告时，无需安装前端依赖或构建，直接使用 Skill 自带的脚本。`--reply` 生成三条 Markdown 链接和报告旁的 `link.txt`。换成 `--save` 则输出原始网址并新建 TXT；省略选项只输出网址。

```sh
node skills/capsule-recap/scripts/link.mjs local/2026/report.json --reply
```

构建后，`pnpm demo` 会生成离线版 `local/demo.html` 和个人链接 `local/link.txt`。`pnpm encode` 只在终端输出链接。两条命令默认使用 `https://recap.agent-capsule.ai/`，可在文件名后指定其他站点地址。

```sh
pnpm demo local/2026/report.json
pnpm encode examples/sample.json
```

## 数据接口（Capsule v2）

以 [examples/sample.json](../examples/sample.json) 为起点，语言为简体中文。`pnpm build` 从 [src/model.ts](../src/model.ts) 生成 [schema/capsule-v2.schema.json](../schema/capsule-v2.schema.json)，同时更新 [Skill 自带的 Schema](../skills/capsule-recap/references/capsule-v2.schema.json)。

`pnpm test` 会逐字节比对两份 Schema，并校验其内容是否与网页模型一致。修改模型后运行 `pnpm build`，将两份生成文件一起提交。JSON Schema 不包含 Zod 的跨字段校验；这类规则写在 [report-rules.mjs](../skills/capsule-recap/scripts/report-rules.mjs)，由网页、组装及链接生成共用，不能依赖前端包或 Node 专用 API。

**预设与生成解耦**：开场动画文案、每页引导语、署名（固定 `Capsule`）、视觉主题、峰值月与峰值时段推导均由前端预设，不写入 JSON。

| 字段 | 内容 |
| --- | --- |
| `version`, `year` | 协议版本 `2` 和四位年份 |
| `recipient` | 可选，收件人称呼（缺省显示「你」） |
| `observed` | 可选，`{ first, last }` 记录可见日期边界，供前端自动提示覆盖范围 |
| `chapters` | 1 至 11 个有序语义章节（类型不可重复，按证据自动增减与排序） |
| `letter` | 必填：`date`、可选 `salutation`、`paragraphs`（支持 `***`、`> `、`**加粗**`） |
| `posters` | 可选，最多 6 句，每句最多 88 字，用于封存页摘录海报 |

| `chapters[].type` | 核心字段 |
| --- | --- |
| `rhythm` | `activeDays`、`sessions`、可选 `turns`、`streak`、`gap`、`monthDays[12]`、可选 `note` |
| `clock` | `hours[24]`、`night: { days, latest }`、`busiestDay` |
| `seasons` | `series`（1–4 项 `{ name, months }`）、`milestones`（1–6 项 `{ label, text }`）、可选 `note` |
| `phrases` | `phrases`（1–4 句）、`note` |
| `deepest` | `topic`、可选 `date`、`rounds`、`paragraphs` |
| `portrait` | 一句整体印象 `summary`（≤90 字，兼容旧版可省略）、`tags`（2–4 项 `{ label, evidence }`）、可选 `mbti: { guess, evidence }`、名词短语 `title` |
| `change` / `pushback` | `paragraphs`（1–4 段） |

## URL 编码与站点部署

URL 结构为 `#v2:<Base64URL(Gzip(UTF-8(JSON)))>`，不带填充等号。限制解压后 256 KiB，解码时校验 Gzip CRC 和数据结构。

部署时只将 `dist/index.html` 放在站点根路径。构建会内嵌 [examples/sample.json](../examples/sample.json)，请保留虚构示例。不要发布项目根目录、`local/`、`test-results/` 或个人版预览。
