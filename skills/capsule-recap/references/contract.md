# 一个模块的工作台

从 recap 项目运行。以下用 `$SRC` 表示用户指定的导出目录（或其 history 子目录），`$RUN` 表示本次私有工作目录，`$S` 表示本 Skill 目录。只读源文件，工作目录用新的 `local/<批次>` 或仓库外的私有目录；不要把证据放入构建产物。脚本需 Node 22.13+，不调用模型。文案由执行 Prompt 的 Agent 写。

## 取证

```sh
S=skills/capsule-recap
node "$S/scripts/history.mjs" "$SRC"
node "$S/scripts/history.mjs" "$SRC" --month 8 --offset 0 --limit 12
node "$S/scripts/history.mjs" "$SRC" --day 2026-08-14
node "$S/scripts/history.mjs" "$SRC" --session s4 --width 60
node "$S/scripts/history.mjs" "$SRC" --find '请先'
node "$S/scripts/history.mjs" "$SRC" --ref s4:13 --width 240
```

- 每条命令可加 `--year 2026 --zone Asia/Shanghai`，整批使用同一口径。无筛选时返回 `facts`，不含正文。其余筛选可以组合，`matches` 为分页前的命中消息数，`sessions` 是不同会话数。`--find` 为区分大小写的字面子串，每条消息最多计一次。默认只展示前 20 条、每条 90 个字符；用 offset 翻页。省略号不属于原文，引用前查单条。`s4:13` 指当前 manifest.sessions 第 4 项、JSONL 第 13 行，均从 1 开始；换快照后重新取证。
- 只统计本地年内、有效时间、非空的用户发言。过滤已标记的内部会话、自动心跳等，剥离已知的附件前缀。分叉中同时间戳且同文本的消息只记一次，优先归到用户发言较多的路径；`sessions` 是仍有独立发言的路径数，非原始文件数。长会话与分叉都须复核语义。工具无法识别所有粘贴文本和代发消息。
- `coverage` 表示导出质量，`first/last` 是可见用户发言边界，不保证中间完整。`months` 是 1 至 12 月的活跃日数和发言数；`hours` 是 0 至 23 时的发言数。`bySession` 的每项为 [会话代号, 发言数]，降序排列。无夜间发言、无整天空档等情况下对应事件是 null。不要用 UTC 日期直接分组。
- 需要批量筛选时，脚本导出 `history(source, year, zone) → {facts, turns}` 和 `query(turns, filters)`。优先在本地做计数、按月分组和抽样，不把整库提示词塞入上下文。只在会话上下文确有必要时回看同一 JSONL 邻近的可见回复，不能把回复计作用户证据。

## 片段

按 `<id>.json` 各写一份 UTF-8 JSON，不加代码围栏。下面只是结构示例，不能借用其内容或 ref：

```json
{
  "refs": ["s4:13", "s8:7"],
  "data": {"months": [8, 10]},
  "body": {
    "type": "narrative",
    "title": "那两次改名",
    "paragraphs": ["八月你改了一次按钮的名字。十月你把它改了回来。"]
  }
}
```

- `refs` 用实际的消息代号，或 `facts.` 加顶层字段名（如 `facts.streak`）。`data` 可选，只放本页需要复核的结构化值、分组与引用，不存原始长文。无法支持的普通章节仅输出 `{"skip":"具体原因"}`。缺文件不是跳过。信件必需，证据不足就暂停整篇组装。
- `body` 只放网页可用的一个 v1 章节或信件，禁止额外字段、HTML、空串。章节必填 type、title（≤38 字），可选 note（≤150 字）。`overview` 的 items 为 1–5 项，`timeline` 为 2–12 项，`comparison` 恰好 2 项；每项 `{"label":"最多20字","text":"最多85字"}`。`quote` 用 quote（≤100 字）及可选 label（≤30 字）。`narrative` 用 paragraphs（1–6 段，每段 ≤200 字）。信件字段见 letter Prompt。字数按 JS 字符串长度算。
- 需要新的图表时读取片段的 data，不往 v1 正文塞新字段。改顺序只需改顺序文件；删页可直接从 modules 移除；加页提供新 ID、同名 Prompt 与片段即可。信件在网页中固定为独立尾页。

## 整篇交付

写 `$RUN/meta.json`。名字来自用户指定的显示名，未知用「你」和「Agent」。封面可用观测日期；海报只用原创、无敏感信息的句子，不默认转发原话。示例：

```json
{
  "year": 2026,
  "zone": "Asia/Shanghai",
  "recipient": {"name": "你"},
  "author": {"name": "Agent"},
  "cover": {"title": "我们聊过的这一年", "subtitle": "来自这台设备上的对话"},
  "posters": [{"text": "有些问题，值得多问一次。"}]
}
```

```sh
node "$S/scripts/assemble.mjs" "$RUN" "$SRC"
```

第三个可选参数是自定义顺序文件。输出为新建的 `$RUN/report.json`；为防覆盖，重组前将旧成品另存。脚本复核引用存在性和 quote 字面命中，剥离 refs、data、zone 与跳过原因。不替代语义复核与 [v1 校验](../../../schema/capsule-v1.schema.json)。安装项目依赖后用以下命令调用网页的真实解析器，不输出个人链接：

```sh
node --import tsx --input-type=module -e 'import {readFileSync} from "node:fs"; import {parseJson} from "./src/model.ts"; parseJson(readFileSync(process.argv[1], "utf8"))' "$RUN/report.json"
```
