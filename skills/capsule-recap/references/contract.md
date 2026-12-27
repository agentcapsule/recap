# 一个模块的工作台（Capsule v2）

从 recap 项目运行。以下用 `$SRC` 表示用户指定的导出目录（或其 history 子目录），`$RUN` 表示本次私有工作目录，`$S` 表示本 Skill 目录。只读源文件，工作目录用新的 `local/<批次>` 或仓库外的私有目录；不要把证据放入构建产物。脚本需 Node 22.13+，不调用模型。文案由执行 Prompt 的 Agent 写。

## 取证

```sh
S=skills/capsule-recap
node "$S/scripts/history.mjs" "$SRC"
node "$S/scripts/history.mjs" "$SRC" --sample --width 60
node "$S/scripts/history.mjs" "$SRC" --month 8 --offset 0 --limit 12
node "$S/scripts/history.mjs" "$SRC" --day 2026-08-14
node "$S/scripts/history.mjs" "$SRC" --session s4 --width 60
node "$S/scripts/history.mjs" "$SRC" --find '请先'
node "$S/scripts/history.mjs" "$SRC" --ref s4:13 --width 240
```

- 每条命令可加 `--year 2026 --zone Asia/Shanghai`，整批使用同一口径。无筛选时返回 `facts`，不含正文。其余筛选可以组合，`matches` 为分页前的命中消息数，`sessions` 是不同会话数。`--find` 为区分大小写的字面子串，每条消息最多计一次。默认只展示前 20 条、每条 90 个字符；用 offset 翻页。省略号不属于原文，引用前查单条。`s4:13` 指当前 manifest.sessions 第 4 项、JSONL 第 13 行，均从 1 开始；换快照后重新取证。
- `--sample` 在筛选后按月等距选最多三个会话，取其当月首尾发言，默认最多 72 条。只用来找到要回看的会话，不据此计频、选冠军或下人格结论。matches、sessions 仍是抽样前的统计。
- 只统计本地年内、有效时间、非空的用户发言。过滤已标记的内部会话、自动心跳等，剥离已知的附件前缀。分叉中同时间戳且同文本的消息只记一次，优先归到用户发言较多的路径；`sessions` 是仍有独立发言的路径数，非原始文件数。长会话与分叉都须复核语义。工具无法识别所有粘贴文本和代发消息。
- `coverage` 表示导出质量，`first/last` 是可见用户发言边界，不保证中间完整。`months` 是 1 至 12 月的活跃日数和发言数；`hours` 是 0 至 23 时的发言数。`bySession` 的每项为 `[会话代号, 发言数]`，降序排列。无夜间发言、无整天空档等情况下对应事件是 `null`。不要用 UTC 日期直接分组。
- 需要批量筛选时，脚本导出 `history(source, year, zone) → {facts, turns}` 和 `query(turns, filters)`。优先在本地做计数、按月分组和抽样，不把整库提示词塞入上下文。只在会话上下文确有必要时回看同一 JSONL 邻近的可见回复，不能把回复计作用户证据。

## 片段（v2）

按 `<id>.json` 各写一份 UTF-8 JSON，不加代码围栏。下面只是结构示例，不能借用其内容或 ref：

```json
{
  "refs": ["s4:13", "s8:7"],
  "data": {"earlierRefs": ["s4:13"], "laterRefs": ["s8:7"]},
  "body": {
    "type": "change",
    "paragraphs": [
      "这里放写给读者的正文。"
    ]
  }
}
```

- `refs` 用实际的消息代号，或 `facts.` 加顶层字段名（如 `facts.streak`）。`data` 可选，只放本页需要复核的结构化审校信息，组装时自动剥离，不进入最终报告。无法支持的普通章节仅输出 `{"skip":"具体原因"}`。缺文件不是跳过。信件必需，证据不足就暂停整篇组装。
- `body` 只放网页可用的 **Capsule v2** 语义章节或信件，禁止额外字段、HTML、空串，也不写前端预设的开场文案、页面引导标题、署名、主题或思考链。字数按 JS 字符串长度算。
- 各模块 `body` 结构速览（完整硬限制见 [capsule-v2.schema.json](../../../schema/capsule-v2.schema.json)）：
  - `rhythm`：`activeDays`、`sessions`、可选 `turns`、`streak`（或 `null`）、`gap`（或 `null`）、`monthDays`（12 项，`null` 或非负整数）、可选 `note`（≤140 字）。峰值月由前端自动计算。
  - `topics`（默认停用）：`items`（1–5 项，每项 `name` ≤24 字、`summary` ≤90 字）、可选 `note`（≤140 字）。
  - `clock`：`hours`（24 项非负整数）、`night: { days, latest: { date, time } | null }`、`busiestDay: { date, turns, story } | null`（`story` ≤160 字）。峰值时段由前端自动计算。
  - `seasons`：`series`（1–4 项，`name` ≤24 字、`months` 升序无重 `1..12`）、`milestones`（1–6 项，`label` ≤20 字、`text` ≤100 字）、可选 `note`（≤140 字）。
  - `phrases`：`phrases`（1–4 句，建议 2–3 句，每句 ≤60 字）、`note`（≤220 字）。
  - `deepest`：`topic`（≤36 字）、可选 `date`（≤20 字）、`rounds`（≥2）、`paragraphs`（1–4 段，每段 ≤240 字）。私有 data 必填 initialRef 和 followupRefs，均列入 refs；同一会话按时间排序，首次请求不计入跟进。
  - `portrait`：`tags` 为 2–4 项 `{label,evidence}`，形容词 ≤8 字、不重复，依据 ≤160 字。可选 `mbti: {guess,evidence}`，guess 只写四个大写字母，界面单独标明「猜测」。`title` ≤18 字，为落在具体名词上的完整称呼。私有 `data.tagRefs` 是与 tags 同序的消息代号二维数组，若有 MBTI，在末尾追加一组。每组至少两个独立会话，所有代号也要列入 refs。不可把编号带进 evidence。
  - `change` / `pushback`：`type` 与 `paragraphs`（1–4 段，每段 ≤260 字）。两页各自从不同话题、至少两场独立会话取证，消息代号列入私有 `refs`。`change` 另须在 `data.earlierRefs` 和 `data.laterRefs` 列出前、后两组代号，前组全部早于后组，两组合计覆盖至少两个会话。脚本核对会话和时间，跨话题、反例及判断是否成立由作者复核。
  - `letter`：`date`（`YYYY-MM-DD`）、可选 `salutation`（≤64 字）、`paragraphs`（1–200 段，每段 ≤3000 字）。不加 `type` 或 `signature`（署名固定由网页呈现 `Capsule`）。

### 读到这里停一下

`body.emphasis` 是可选的原文数组，和 `paragraphs` 或 `note` 同级。只适用于 `deepest`、`change`、`pushback`、`letter` 的普通正文段（每页 1–2 处，每段至多一处），以及 `phrases.note`（至多一处）。没有合适的就省略。

- 每项从定稿逐字摘出，在本页正文恰好出现一次，不跨行，最多 36 字。重复时带上必要的上下文，改稿后重新核对。不要选称呼、署名、引用块或分隔符。
- 段内摘几个字会有划线高光。数量保留完整数值和单位，如「12 次」，不截取年份中的几位。若要把一句话放大，连标点选中整个独立短段，每页最多一个。网页负责样式，正文保持纯文本。

例如 `"paragraphs": ["你只改了一个字，把应该换成了想。", "我喜欢这个改动。"], "emphasis": ["把应该换成了想", "我喜欢这个改动。"]`。只是字段示例，不要套用句子。

## 整篇交付

写 `$RUN/meta.json`。只需年份、时区、可选收件人称呼和可选摘录海报句子（原创、无敏感信息、每句 ≤88 字，最多 6 句）。示例：

```json
{
  "year": 2026,
  "zone": "Asia/Shanghai",
  "recipient": "你",
  "posters": [
    "有些问题，值得多问一次。"
  ]
}
```

```sh
node "$S/scripts/assemble.mjs" "$RUN" "$SRC"
```

第三个可选参数是自定义顺序文件。输出为新建的 `$RUN/report.json`；为防覆盖，重组前将旧成品另存。脚本自动根据 `facts.first/last` 写入 `observed`，复核引用存在性、`body.type === id`，并对 `rhythm` 与 `clock` 的统计数值与 `history.mjs` 原值交叉校验，最后剥离 `refs`、`data`、`zone` 与跳过原因。不替代语义复核与 [v2 校验](../../../schema/capsule-v2.schema.json)。安装项目依赖后用以下命令调用网页的真实解析器，不输出个人链接：

```sh
node --import tsx --input-type=module -e 'import {readFileSync} from "node:fs"; import {parseJson} from "./src/model.ts"; parseJson(readFileSync(process.argv[1], "utf8"))' "$RUN/report.json"
```
