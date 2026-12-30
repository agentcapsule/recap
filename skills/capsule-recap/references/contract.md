# 写作与交付约定（Capsule v3）

脚本只需 Node.js 22.13+（使用内置 `node:sqlite`，无第三方依赖），可在任意工作目录离线运行，不调用模型。先确定三个绝对路径：

- `$S`：当前 [SKILL.md](../SKILL.md) 所在目录（本文件 `references/` 的上一级）。
- `$SRC`：[准备与委派说明](setup.md) 确定的历史目录（默认 `~/.capsule/history`，或用户提供的离线快照目录，只读）。
- `$RUN`：本次任务新建的私有工作目录（位于历史目录和 Skill 目录之外）。

## 1. 生成本地时区精确统计与会话导览

待全部选定来源（含网页端与导出 ZIP）收集完成后，再运行一次：

```sh
node "$S/scripts/history.mjs" "$SRC" --prepare "$RUN" --year 2026 --zone Asia/Shanghai
```

- 当 `$SRC` 中存在 `index.sqlite`（`cap@next` 标准历史库）时，脚本以只读模式查询索引，自动涵盖本机编码/办公客户端、已保留的远端 SSH 记录，以及全部已导入的网页端（ChatGPT / Gemini / DeepSeek）与办公转写记录，并沿用 `cap` 的网页预览/导出配对去重与 `day-only` / `undated` 口径；若仅含 `manifest.json` 则自动兼容离线快照模式。
- 若用户明确限定只回顾部分来源或客户端，可附带 `--source <source>` 或 `--harness <client>`（如 `--source local`、`--harness chatgpt`）；默认不传以纳入全部已收集来源。

会在 `$RUN` 中生成两份不含聊天正文的私有文件：

- `facts.json`：全年精确统计，包括 `first`/`last`、`firstTurn`、`activeDays`、`sessions`、`turns`、`timedTurns`（含精确时刻的发言数）、`tools`（归一化后的客户端列表）、`deviceCount`、`streak`、`gap`、`months`、`hours`（仅统计带精确时刻的消息，不含 `day-only`）、`peakHours`、`bandTurns`、`nightDays`、`latestNight`、`busiestDay`、`bySession` 及 `coverage`（含 `dayOnly`、`undated` 缺口计数）。没有可用发言时停止并说明缺口。
- `sessions.jsonl`：每行一个有效会话，含 `session`（在 `index.sqlite` 模式下即为可直接传给 `cap history --session <id>` 的 16 位 ID）、`path`、`source`、`harness`、可选 `title`、`turns`、`firstDate`、`lastDate`、`days`（按本地日期列出有效原文件行号）。

## 2. 跨月、跨来源读原文

- **通过 Capsule 收集的历史**：直接遵循已安装 `cap` Skill 的 `recall/README.md`（*Look up existing history* / *Browse chats by month* / *Add selected web chats and resume*），使用 `cap history` 系列命令跨月份、跨客户端读原文（包括用 `cap history --status --year 2026 --json` 复核各端覆盖与 `undated` 情况，用 `cap history --session <id> --json` 结合 `facts.firstTurn` / `facts.latestNight` / `facts.busiestDay` 和 `sessions.jsonl` 中的 16 位 `session` ID 核实原话与上下文）。
- **离线 `manifest.json` 快照**：直接读取 `$SRC` 下 `sessions.jsonl` 指向的 JSONL 文件，按 JSON 解析原话。
- **兼顾主线与人的侧面**：`facts.bySession` 里条数最多的通常是长线编码或工作任务；读原文时，除了主线事项，请刻意跨月份、跨客户端（特别是网页端 ChatGPT / Gemini / DeepSeek 及日常非编码对话）去翻那些短但有情绪温度、个人困惑、生活切片、自我反思或语气起伏的会话，先整体感受对方的聊天生态，再决定各屏的重心。
- 只把过滤后的用户发言当本人原话，分清用户写的、粘贴的材料与助手的回复。

## 3. 按屏写模块 JSON（无 `refs` 包装）

按 [order.json](../order.json) 在 `$RUN` 下写入 `<id>.json`（UTF-8 纯 JSON，不加代码围栏）。**直接输出语义字段，不要包 `{ refs, data, body }` 外壳**。素材不足的可选模块只写 `{"skip":"具体原因"}`；`letter.json` 必需。若 `facts.timedTurns === 0`（例如仅有按日日期的网页记录、缺少具体时刻），`clock.json` 应写 `{"skip":"缺少具体时刻记录"}`。

所有字数上限均按 390px 像素纸面容量设定（JS 字符串长度）；完整约束见 [capsule-v3.schema.json](capsule-v3.schema.json)。

| 文件 | 对应屏幕 | 脚本自动注入（模型不用手抄） | 模型只需输出的语义字段 |
| --- | --- | --- | --- |
| `opening.json` | 01 · 这一年，从这里说起 | — | `quote`（≤56，面向全年的开场白，不加引号）、可选 `highlight`（≤18，须在 `quote` 内）、`echo`（≤56）、可选 `fragments`（3–10 个，推荐 6–10 个，每个 ≤8 字、无隐私） |
| `rhythm.json` | 02 · 相处的日子 | `activeDays`、`sessions`、`turns`、`streak`、`gap`、`monthDays` | 可选 `note`（≤96 字，适配 3–4 短行）；无可写内容时直接输出 `{}` |
| `clock.json` | 03 · 生物钟表盘 | `hours`、`night.days`、`night.latest.{date,time}`、`busiestDay.{date,turns}` | 可选 `nightStory`（≤48，对应 00:00–04:59 最晚那条）、可选 `bands: { peak?, morning?, afternoon?, evening? }`（每条 ≤56，`morning` 05–11、`afternoon` 12–17、`evening` 18–23） |
| `tracks.json` | 04 · 念头的变化 | — | `early`（≤40）、`middle`（≤40）、`later`（≤36）、可选 `accent`（≤14，须在 `later` 内）、`note`（≤48） |
| `phrases.json` | 05 · 听见你的口头禅 | — | `items`（1–3 项 `{ text ≤32, highlight? ≤12 }`）、`note`（≤90）、可选 `emphasis`（≤28，须在 `note` 内） |
| `project.json` | 06 · 最上心的一件事 | — | 可选 `title`（≤16，默认「今年，最上心的一件事」）、`name`（≤28）、`span`（≤20）、可选 `stamp`（建议 2 字，最多 4 字，如「落地/成形/上线/定稿/通关/入住/在途」）、`items`（3–5 项 `{ text ≤18, cut? }`）、`stages`（2–4 项 `{ label ≤6, period ≤18, text ≤72, highlight? ≤22 }`）、可选 `summary`（≤68） |
| `shift.json` | 07 · 年初与现在 | — | `before: { period, quote ≤64, echo ≤18 }`、`after: { period, quote ≤64, highlight? ≤20, echo ≤18 }`、`headline`（≤40）、`reflection`（≤56） |
| `portrait.json` | 08 · 我眼里的你 | — | `titleLines`（固定 2 行，每行最多 12 字，第二行建议不超过 10 字，如 `["给日常留声的", "收藏家"]`）、`subtitle`（≤40）、`tags`（2–4 项、推荐 3 项不重复 `{ label ≤8, evidence ≤160 }`，每条取证建议 80–100 字） |
| `letter.json` | 09 · 写给你的一封长信 | — | 可选 `salutation`（≤36）、`paragraphs`（1–200 段，每段 ≤3000，正文建议总长 1000–1500 字；仅整段支持 `> ` 引用、`***` 分隔、`**加粗**`，勿用行内星号）、可选 `emphasis`（建议 1–2 处，最多 3 处，每处 ≤48 字，须为普通正文单行原文且在正文恰好出现一次、每段至多一处）、可选 `ps`（≤180） |

### 元信息与第 10 屏封存（`meta.json`）

```json
{
  "year": 2026,
  "zone": "Asia/Shanghai",
  "recipient": "你",
  "seal": {
    "sampleNote": "留给明年自己的一句参考（≤48 字）",
    "posterQuote": "封存卡金句（≤40 字）"
  }
}
```

第 10 屏 `seal` 写作要点（均可选，建议结合今年聊过的事用心填写）：
- `sampleNote`（≤48 字）：点击输入框示例时填入的参考句，像替对方起一个头——紧扣今年真正聊过的小事或小约定，自然轻巧。
- `posterQuote`（≤40 字）：会印在可公开分享的封存纪念卡上，凝练有回味，不带隐私细节或内部代号。

> 若第 1 步 `--prepare` 使用了 `--source` 或 `--harness` 过滤范围，可在 `meta.json` 中写入相同的 `source` / `harness`（字符串数组或字符串）以便组装复核。

## 4. 组装与校验

```sh
node "$S/scripts/assemble.mjs" "$RUN" "$SRC"
```

- 自动校验历史批次/索引状态、年份和时区是否一致；自动将 `observed`、`sources`、`rhythm` 和 `clock` 的硬统计注入成品。
- 自动调用 [validate-report.mjs](../scripts/validate-report.mjs) 和 [report-rules.mjs](../scripts/report-rules.mjs) 检查 Schema、字数上限、标签唯一性和全部高亮子串逐字匹配。
- 校验失败时修正对应模块文件再重试（最多两轮），不得交付未通过校验的报告。生成前若已有旧 `report.json`，先另存再重跑。

## 5. 个人链接

请在**工作区沙盒外**运行（以便用户的系统浏览器能够访问本机 `127.0.0.1` 短链端口）：

```sh
node "$S/scripts/link.mjs" "$RUN/report.json" --reply
```

`--reply` 会在报告旁写出 `open.html`（永久本地跳转页）与 `link.txt`（原始 `#v3:` 完整网址），并在后台启动一个仅监听 `127.0.0.1` 随机端口与随机路径的轻量跳转服务（默认 15 分钟自动退出，不留常驻进程），输出四条可直接发给用户的简短 Markdown 链接（**不含超长 Base64 网址，避免模型复述出错**）：

1. **点击打开我的 2026 年度胶囊**：指向 `http://127.0.0.1:<port>/<token>`，点击后由本机直接跳转至完整网页（15 分钟内有效）。
2. **本地打开页（HTML）**：`file://` 指向 `open.html`，短链过期后在文件管理器双击即可重新打开。
3. **完整网址（TXT）**：`file://` 指向 `link.txt`，方便复制整行 `#v3:` 网址到手机浏览器。
4. **可导入报告（JSON）**：`file://` 指向原始 `report.json`，可在页面目录中点击「导入 JSON」打开。

报告体积上限为 256 KiB：
- 无本地浏览器或仅需离线静态文件时，使用 `--files`（写出 `open.html` 与 `link.txt` 并输出三条 `file://` 链接，不启动端口）；
- 需同时写出文件并打印原始 `#v3:` 网址用 `--save`；
- 仅打印原始 `#v3:` 网址省略参数；需调整本机短链有效时长可附带 `--ttl <秒>`（1–3600）。
