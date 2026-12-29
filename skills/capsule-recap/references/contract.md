# 一个模块的工作台（Capsule v2）

脚本可以从任意工作目录运行，只需 Node.js 22.13+，不调用模型。文案由执行 Prompt 的 Agent 写。先按本次任务设置以下三个绝对路径。

- `$S` 指向本次加载的 [SKILL.md](../SKILL.md) 所在目录，即本文件所在的 `references` 目录的上一级。
- `$SRC` 指向[来源与采集](collection.md)确定的快照目录。只读源文件。
- `$RUN` 指向为本次生成新建的私有工作目录，放在导出目录和 Skill 目录之外。不要把原始证据和审校片段写入公开目录或构建产物。

## 准备一次

在新建的 `$RUN` 中准备全年统计和文件定位信息，替换为实际年份、时区。整篇和各个模块共用这一份。不要在同一批次中换快照。

```sh
node "$S/scripts/history.mjs" "$SRC" --prepare "$RUN" --year 2026 --zone Asia/Shanghai
```

命令返回摘要，`root` 是解析后的快照根目录。两份新建的私有文件不含聊天正文。

- `facts.json` 保存年度统计。没有可用发言就停止，说明缺口。
- `sessions.jsonl` 每行对应一个有有效发言的会话，含 `session`、相对 `root` 的 `path`、可用时的 `source` 和 `harness`。`days` 按本地日期列出过滤、去重后的原文件行号。例如 `{"session":"s4","path":"4.jsonl","days":{"2026-08-14":[13,22]}}` 中的 `s4:13` 指原清单第 4 个会话的第 13 行，均从 1 开始。清单排序及 Capsule 索引 ID 不决定代号。

## Agent 自主检索

先按 `days` 跨月选取长短不同的会话，再自己选择关键词、同义词和反例。命中只提供线索，逐条回到 JSONL 核对。优先小范围读取，避免把整份历史送进上下文。

**本次通过 Capsule 采集**时，可以直接查 Capsule 本地索引。以下示例仅查本机。其他已授权来源逐个替换为回执中的 `source`（例如 `ssh:work`），不要省略来源。

```sh
cap history "请先" --source local --role user -n 20 --json
cap history --source local --session "<命中的 id>" -n 20 --json
```

按需用 `nextOffset` 翻页（`--offset`）。核对 `directory` 的真实路径等于 `root`，且 `indexedAt` 与本次 `coverage.started` 一致。排除 `retained`、内部会话、`sidechain` 和非本次来源。用 `items[].path` 精确匹配会话清单中的 `path`，用 `line` 核对 `days`，由此得到引用。索引摘要可能截断，日期筛选是 UTC，不能直接用它们引用原文或计算本地年度统计。若索引不可用、范围不符或用户只授权指定目录，改用下面的文件方式。

**已有离线快照**直接用 Agent 的文件读取和搜索工具，在 `root` 下按清单选择 JSONL 文件。可按行读取，或用 `rg -n -F -- "关键词" "$FILE"` 在选定文件中找原始行号。只读清单内且真实路径位于 `root` 内的文件，不能递归搜整个历史目录或查询默认 Capsule 索引。JSONL 须按 JSON 解码，不能把转义后的文本直接当原话。

只有 `days` 中列出的用户发言可以作证据。剥离客户端附带的文件和上下文前缀，必要时回看相邻的可见回复，不能把回复计作用户证据。换快照、年份或时区时重新准备和取证。

## 统计口径

- 只统计本地年内、有效时间、非空的用户发言。过滤已标记的内部会话、自动心跳等，剥离已知的附件前缀。分叉中同时间戳且同文本的消息只记一次，优先归到用户发言较多的路径；`sessions` 是仍有独立发言的路径数，非原始文件数。长会话与分叉都须复核语义。工具无法识别所有粘贴文本和代发消息。
- `coverage` 表示导出质量，`first/last` 是可见用户发言边界，不保证中间完整。`months` 是 1 至 12 月的活跃日数和发言数；`hours` 是 0 至 23 时的发言数。`bySession` 的每项为 `[会话代号, 发言数]`，降序排列。无夜间发言、无整天空档等情况下对应事件是 `null`。不要用 UTC 日期直接分组。
- 旧版 `--find`、`--ref`、`--sample` 等仍可单次使用，每次都会重读快照。整篇写作期间无需重复运行。最后组装时会独立读取快照，再核对统计和引用。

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
- 各模块 `body` 结构速览（完整字段约束见 [capsule-v2.schema.json](capsule-v2.schema.json)）：
  - `rhythm`：`activeDays`、`sessions`、可选 `turns`、`streak`（或 `null`）、`gap`（或 `null`）、`monthDays`（12 项，`null` 或非负整数）、可选 `note`（≤140 字）。峰值月由前端自动计算。
  - `topics`（默认停用）：`items`（1–5 项，每项 `name` ≤24 字、`summary` ≤90 字）、可选 `note`（≤140 字）。
  - `clock`：`hours`（24 项非负整数）、`night: { days, latest: { date, time } | null }`、`busiestDay: { date, turns, story } | null`（`story` ≤160 字）。峰值时段由前端自动计算。
  - `seasons`：`series`（1–4 项，`name` ≤24 字、`months` 升序无重 `1..12`）、`milestones`（1–6 项，`label` ≤20 字、`text` ≤100 字）、可选 `note`（≤140 字）。
  - `phrases`：`phrases`（1–4 句，建议 2–3 句，每句 ≤60 字）、`note`（≤220 字）。
  - `deepest`：`topic`（≤36 字）、可选 `date`（≤20 字）、`rounds`（≥2）、`paragraphs`（1–4 段，每段 ≤240 字）。私有 data 必填 initialRef 和 followupRefs，均列入 refs；同一会话按时间排序，首次请求不计入跟进。
  - `portrait`：新稿在 `summary` 写一句整体印象（≤90 字，旧报告可缺省）。`tags` 为 2–4 项 `{label,evidence}`，形容词 ≤8 字、不重复，依据 ≤160 字。可选 `mbti: {guess,evidence}`，guess 只写四个大写字母，界面单独标明「猜测」。`title` ≤18 字，为落在具体名词上的完整称呼。私有 `data.tagRefs` 是与 tags 同序的消息代号二维数组，若有 MBTI，在末尾追加一组。每组至少两个独立会话，所有代号也要列入 refs。不可把编号带进 evidence。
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

第三个可选参数是自定义顺序文件。输出为新建的 `$RUN/report.json`，重组前将旧成品另存。脚本自动根据 `facts.first/last` 写入 `observed`，复核引用存在性、`body.type === id`，并对 `rhythm` 与 `clock` 的统计数值与 `history.mjs` 原值交叉校验，最后剥离 `refs`、`data`、`zone` 与跳过原因。

### 校验与修正

组装和生成链接都会检查 [Capsule v2 Schema](capsule-v2.schema.json) 和网页的跨字段规则。校验失败不交付旧文件或链接。

- 本次生成的报告：按报错路径修正对应的私有片段或元信息，再重新组装、生成链接。`chapters[i]` 从 0 开始，只计未跳过的章节。不要只改成品，也不要重采集。
- 例如 `portrait` 形容词重复时，保留有依据的不同标签；删除重复项或根据原文重写，保持 `evidence`、`data.tagRefs` 和 `refs` 对应。凑不够两个不同标签就按该页约定跳过，不编造。
- 自动修正最多两轮。仍失败、缺少必要依据，或用户只要求将已有 JSON 转链接而未授权改写时，停止并说明字段和原因。不得覆盖用户原件。

### 个人链接

整篇定稿后执行：

```sh
node "$S/scripts/link.mjs" "$RUN/report.json" --reply
```

`--reply` 在报告旁新建 `link.txt`，并输出可直接用于对话的三条 Markdown 链接：报告标题、TXT 文件、JSON 文件。第一项使用引用式链接，只显示「点击打开我的 2026 年度胶囊」（年份随报告变化）。原样保留列表后的空行和引用定义，网址与 TXT 逐字一致，不要在标题后附上网址。重复交付同一份报告会复用完全相同的 TXT；同名文件内容不同则停止，另存旧成品后再试。

仅需原始网址时省略参数；`--save` 也输出原始网址，并新建 TXT。整个过程在本地执行，不把网址或文件交给第三方工具。

脚本失败时不使用旧链接。先按报错检查成稿；报告超过 256 KiB 时需要精简，不能截掉网址。聊天客户端限制长链接时可从 `link.txt` 复制整行到手机浏览器，或在官网首页导入 `report.json`。
