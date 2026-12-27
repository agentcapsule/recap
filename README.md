# Capsule 2026

手机优先的静态年度回顾 H5（暗黑光学胶囊 + 对话流式体验），内容来自一份 **Capsule v2 JSON**。没有外部字体、在线模型、账户或统计脚本。

## 从聊天生成内容

将 [capsule-recap/SKILL.md](skills/capsule-recap/SKILL.md) 作为 Agent 入口。可直接要求「用指定的 Capsule 导出生成 2026 回顾」，或「只重写 phrases，保持其他页不变」。脚本只做本地取证、统计和组装校验，不自动调用模型。操作和 JSON 片段见[输入输出约定](skills/capsule-recap/references/contract.md)。

| 板块 | 网页内容 / 独立 Prompt | 主要依据 |
| --- | --- | --- |
| 一、时间与相处坐标 | [相处刻度与十二个月](skills/capsule-recap/prompts/rhythm.md) | 活跃日、会话、连续与空档、12 个月柱值 |
| | [生物钟与深夜时刻](skills/capsule-recap/prompts/clock.md) | 24 小时分布、深夜、最密集的一天 |
| 二、协作默契与思维版图 | [注意力光谱](skills/capsule-recap/prompts/seasons.md) | 3–4 个主题按月交叠与四季简短叙述 |
| | [你最常跟我说的话](skills/capsule-recap/prompts/phrases.md) | 模型提炼 2–3 句高频表达与叙述展开 |
| | [反复推敲的话题](skills/capsule-recap/prompts/deepest.md) | 同一会话、同一目标的实际跟进次数和分歧 |
| 三、人的变化与锋芒 | [今年最大的变化](skills/capsule-recap/prompts/change.md) | 跨时间、跨话题观察思考方式、感受或与人相处的变化 |
| | [我眼里的你](skills/capsule-recap/prompts/portrait.md) | 跨会话看兴趣和提问方式，点开形容词看依据，再用一个称呼凝练画像 |
| | [最想提醒你的话](skills/capsule-recap/prompts/pushback.md) | 从不同处境里反复出现的取舍，写一句给本人的关心 |
| 四、给你的一封信 | [信件](skills/capsule-recap/prompts/letter.md) | 从原始证据独立写信 |

展示顺序由 [order.json](skills/capsule-recap/order.json) 指定，模块 ID 与位置无关。各页只消费同一份快照和元信息，互不读取成稿。审校用 `refs` 与 `data` 只留在私有片段中，组装时剥离。用 `node --test tests/recap.mjs` 可在没有前端依赖时单独测试内容工具。

默认 8 个内容章节，加上开场、信件与封存共 11 屏。[年度核心话题](skills/capsule-recap/prompts/topics.md) 暂停生成；以后把 `topics` 加回顺序文件的目标位置即可。旧版 v2 的 `moments`、`trait`、`wish` 和 `unfinished` 仍可读取。

写作前用 `history.mjs <导出目录> --sample` 跨月浏览，再回到完整会话复核。抽样不影响统计。画像每个判断须能在至少两场独立对话中找到依据；标签即使脱离解释也应准确、友善。MBTI 只是可选猜测，不上分享海报。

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

重新构建后可生成个人离线版或编码链接（仅输出文本，不上传数据）：

```sh
pnpm demo -- local/your-2026.json
pnpm encode -- examples/sample.json https://agent-capsule.ai/2026/
```

## 数据接口（Capsule v2）

以 [examples/sample.json](examples/sample.json) 为起点。完整格式约束见 [schema/capsule-v2.schema.json](schema/capsule-v2.schema.json)，由 [src/model.ts](src/model.ts) 在构建时自动生成。语言为简体中文。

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
| `portrait` | `tags`（2–4 项 `{ label, evidence }`）、可选 `mbti: { guess, evidence }`、名词短语 `title` |
| `change` / `pushback` | `paragraphs`（1–4 段） |

## 发布与隐私

只将 `dist/index.html` 放在静态站点的 `/2026/` 路径。不要发布项目根目录、`local/`、`test-results/` 或个人版预览。

URL 结构为 `#v2:<Base64URL(Gzip(UTF-8(JSON)))>`，不带填充等号。限制解压后 256 KiB，解码时校验 Gzip CRC 和数据结构。URL 片段不随普通 HTTP 请求发送，但数据没有加密。公开传播时请先检查海报上的文字，优先分享图片。
