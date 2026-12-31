# 开发与部署指南

本文档面向开发者、提示词作者与自行部署站点的用户。如果你只是想生成并查看自己的年度胶囊，请直接阅读 [README](../README.md)。

## 在仓库中从聊天生成内容

如果已克隆本仓库，可以跳过全局安装，直接让 Agent 在仓库根目录阅读 [capsule-recap/SKILL.md](../skills/capsule-recap/SKILL.md)。脚本需要 Node.js 22.13+。

> 请用 `/path/to/export` 中的聊天记录生成我的 2026 年度胶囊，按技能说明将成品保存到 `local/2026/report.json`。

也可以要求 Agent「只重写 `portrait`，保持其他页不变」。脚本只做本地统计聚合、自动注入与组装校验，不自动调用模型。安装升级与 `cap` recall 委派见 [准备与委派说明](../skills/capsule-recap/references/setup.md)，写作约定与长度预算见 [输入输出约定](../skills/capsule-recap/references/contract.md)。

| 屏号 | 模块 ID / 独立 Prompt | 说明与主要依据 |
| --- | --- | --- |
| 01 | [`opening`](../skills/capsule-recap/prompts/opening.md) | 开封胶囊与年度开篇（面向全年的开场白、高亮词、呼应与记忆词片） |
| 02 | [`rhythm`](../skills/capsule-recap/prompts/rhythm.md) | 聊天节律与十二个月（全部统计数字与 `monthDays` 自动注入，Agent 仅写可选 `note`） |
| 03 | [`clock`](../skills/capsule-recap/prompts/clock.md) | 生物钟与深夜时刻（`hours` / `night.days` / 最晚时刻 / 最密集日自动注入，Agent 补全深夜短句与分时段注脚） |
| 04 | [`tracks`](../skills/capsule-recap/prompts/tracks.md) | 这一年，念头的变化（早 / 中 / 后期主线迁移、高亮词与画面感注脚） |
| 05 | [`phrases`](../skills/capsule-recap/prompts/phrases.md) | 听见你的口头禅（1–3 句口头禅与解释注脚） |
| 06 | [`project`](../skills/capsule-recap/prompts/project.md) | 今年最上心的一件事（方案 A：保留开场引导页，去除天数/场次计数；适配作品、项目、生活大事与长期决定，支持取舍型与渐进型） |
| 07 | [`shift`](../skills/capsule-recap/prompts/shift.md) | 年初的你，和现在不一样了（前后气泡对比、主标题与一段收束观察） |
| 08 | [`portrait`](../skills/capsule-recap/prompts/portrait.md) | 我眼里的你（两行称呼、副标题、2–4 枚跨会话形容词标签及依据） |
| 09 | [`letter`](../skills/capsule-recap/prompts/letter.md) | 写给你的一封长信（必填；纯长信开场，支持整段 `> ` 引用、`**加粗**`、`***` 分隔、1–3 处蓝线高亮与可选 `ps`） |
| 10 | `seal`（通过 `meta.json` 提供） | 封存页占位语 `sampleNote` 与封存卡摘录 `posterQuote`（可省略，前端有默认兜底） |

模块清单定义在 [order.json](../skills/capsule-recap/order.json)。各模块直接输出干净的语义 JSON（**不再使用旧版 `refs` / `data` / `body` 包装**），素材不足的可选模块可输出 `{"skip":"原因"}`，前端会自动跳过对应页面（例如省略 `project` 时总页数自动减 1）。用 `node --test tests/recap.mjs` 可在无前端依赖时单独测试全部 Skill 脚本。

写作前运行 `node skills/capsule-recap/scripts/history.mjs <历史目录> --prepare <私有工作目录>` 一次生成 `facts.json` 与 `sessions.jsonl`。脚本原生通过 Node.js 内置 `node:sqlite` 只读查询 `cap@next` 的 `index.sqlite`（自动涵盖本机编码/办公客户端、保留的 SSH 远端记录以及已导入的网页端/ZIP 记录，沿用网页预览/导出配对去重，并区分 `day-only` 与 `undated`），同时向后兼容不含 SQLite 的离线 `manifest.json` 快照。组装时 `assemble.mjs` 会重新核对索引状态/批次与时区，自动注入所有确定性统计字段（如 `observed`、`sources`、`rhythm` 指标、`clock` 分布与日期），同时拦截冲突伪造数字与跨字段规则违规。

## 开发与构建

使用 Node.js 22.13+ 或更新的 LTS 版本。

```sh
pnpm install
pnpm dev
pnpm build
pnpm test
pnpm test:browser
```

开发时可在仓库根目录直接用网页解析器校验本地报告：

```sh
node --import tsx --input-type=module -e 'import {readFileSync} from "node:fs"; import {parseJson} from "./src/model.ts"; parseJson(readFileSync(process.argv[1], "utf8"))' local/2026/report.json
```

已有完整 `report.json` 时，无需安装前端依赖或构建，直接使用 Skill 自带脚本（生成本地 `open.html`、`link.txt` 并启动 15 分钟本机短链跳转；无本地浏览器环境可改用 `--files`）：

```sh
node skills/capsule-recap/scripts/link.mjs local/2026/report.json --reply
```

构建后，`pnpm demo` 会生成离线单文件 `local/demo.html` 和个人链接 `local/link.txt`；`pnpm encode` 只在终端输出 `#v3:` 链接。两条命令默认使用 `https://recap.agent-capsule.ai/`，可在文件名后指定其他站点地址：

```sh
pnpm demo local/2026/report.json
pnpm encode examples/sample.json
```

## 场景开发与回归

[场景注册表](../src/scenes/index.ts) 将数字屏号映射到同名业务目录。以第 09 屏为例，直接编辑 [模板](../src/scenes/letter/template.html)、[样式](../src/scenes/letter/style.css) 和 [场景逻辑](../src/scenes/letter/index.ts)。模板只包含场景内部的 HTML，样式选择器保留对应的 `.scene-host[data-sid='09']` 前缀，避免转场时两屏样式互相影响。Vite 通过 `?raw` 导入模板和样式，再由 [SceneRunner](../src/core/SceneRunner.ts) 挂载，无需生成场景代码。

每屏实现 [SceneDefinition](../src/core/SceneTypes.ts) 的 `mount(ctx)`，返回重绘、自动播放和测试所需的动作。屏号决定 [StoryMapper](../src/core/StoryMapper.ts) 提供的 `ctx.story` 类型；缺少数据的可选章节在挂载前跳过。

- 用 `ctx.query()` 查询模板中必有的元素，可选元素用 `ctx.root.querySelector()`。转场期间两屏可能同时存在。
- 通过 `ctx.on()` 注册事件，使用上下文提供的动画帧和定时器。退出时解绑事件，卸载时取消剩余任务；字体加载等异步操作完成后先检查 `ctx.disposed`。
- 从 `ctx.reducedMotion` 读取动效偏好，播放器仅通知当前场景执行 `onMotionChange()`。
- 导航和图片保存分别调用 `ctx.navigate()` 和 `ctx.savePng()`。

浏览器测试需要本机安装 Chrome，读取的是构建后的 `dist/index.html`。在同一台机器、同一 Chrome 版本下进行视觉对比：

1. 修改前运行 `pnpm build` 和 `pnpm test:visual --update`，记录十屏在 320×568、390×844 和 1320×900 下的静态截图。
2. 修改后重新运行 `pnpm build` 和 `pnpm test:visual`，逐张比较。基线与当前截图分别保存在 `test-results/visual/baseline` 和 `test-results/visual/actual`，不提交到 Git。
3. 改动 [共享绘制和排版](../src/scenes/shared) 时，先用旧版运行 `pnpm test:visual --motion --update`，再用新版运行 `pnpm test:visual --motion`。该模式逐屏推进 50 帧（800 ms），比较 390×844 下的入场画面。可用 `--html=路径` 指定已保存的离线版本。
4. 运行 `pnpm test:browser`，验证交互、动态转场、回访和图片导出。固定时钟下的截图不能替代此项测试。

## 数据协议（Capsule v3）

以 [examples/sample.json](../examples/sample.json) 为起点，语言为简体中文。`pnpm build` 从 [src/model.ts](../src/model.ts) 生成 [schema/capsule-v3.schema.json](../schema/capsule-v3.schema.json)，同时同步 [Skill 内置 Schema](../skills/capsule-recap/references/capsule-v3.schema.json)。

`pnpm test` 会逐字节比对两份 Schema，并校验其与 Zod 模型一致。JSON Schema 无法表达的跨字段规则（如 `highlight` / `accent` / `emphasis` 逐字校验、`monthDays` 之和、画像标签去重、长信高亮约束等）统一写在 [report-rules.mjs](../skills/capsule-recap/scripts/report-rules.mjs)，由网页解析器、组装脚本与链接脚本共用，不依赖前端包或 Node 专用 API。

**数据与表现解耦**：JSON 只承载语义内容；换行拆句（高亮安全断行）、称谓兜底、峰值月/时段推导、像素纸面渲染与图片导出布局由 [src/data/hydrator.ts](../src/data/hydrator.ts) 和各场景模块在前端完成。

| 顶层字段 | 必填 | 内容 |
| --- | --- | --- |
| `version`, `year` | 是 | 协议版本 `3` 与四位年份 |
| `recipient` | 否 | 收件人称呼（缺省显示「你」） |
| `observed` | 否 | `{ first, last }` 可见日期边界（由 `assemble.mjs` 自动注入） |
| `sources` | 否 | `{ tools, deviceCount }` 工具与设备来源统计（由 `assemble.mjs` 自动注入） |
| `opening` | 否 | 01 屏年度开场白、高亮词、呼应与记忆词片（Schema 仍兼容旧版可选 `firstDate`） |
| `rhythm` | 否 | 02 屏活跃天数、会话/条数、连续与空档、12 月天数与注脚 |
| `clock` | 否 | 03 屏 24 小时分布、深夜与最密集日、分时段注脚 |
| `tracks` | 否 | 04 屏早/中/后期念头主线、高亮词与注脚 |
| `phrases` | 否 | 05 屏 1–3 句口头禅与解读注脚 |
| `project` | 否 | 06 屏事项/作品名称、跨度、印章、3–5 条稿纸条目（`cut` 可选）、2–4 步演进与总结 |
| `shift` | 否 | 07 屏前后气泡对比、主标题与一段观察 |
| `portrait` | 否 | 08 屏两行称呼、副标题、2–4 枚形容词标签（含依据） |
| `letter` | 是 | 09 屏长信：可选 `salutation`、`paragraphs`（1–200 段）、可选 `emphasis`（1–3 处，每处 ≤48 字）、可选 `ps` |
| `seal` | 否 | 10 屏可选 `sampleNote` 与 `posterQuote` |

## URL 编码与站点部署

URL 结构为 `#v3:<Base64URL(Gzip(UTF-8(JSON)))>`，不带填充等号。限制解压后 256 KiB，解码时校验 Gzip CRC32 和 Capsule v3 数据结构。

部署时只将 `dist/index.html` 放在站点根路径。构建会内嵌公开虚构示例（`examples/sample.json` 与 `src/data/personas.ts`），请勿发布项目根目录、`local/`、`test-results/` 或个人版预览。

## 访问统计

仅官方仓库的 Pages 发布任务开启 `VITE_RECAP_ANALYTICS=1`。客户端还会检查正式域名和 DNT/GPC。普通构建、开发服务器和离线文件默认不发送事件。运行 `VITE_RECAP_ANALYTICS=1 pnpm build` 后执行 `node tests/analytics-browser.mjs`，用本地 Chrome 拦截请求验证隐私与计数。

看板在统计 Worker 根路径，页面只在内存中持有登录口令。按北京时间汇总，每次加载计一次访问，切换或导入报告可增加打开次数。每次挂载报告时，同一章节首次到达才计数。末屏到达率包含跳转，跨日和漏报会影响比值。系统分享完成或触发下载才计入导出，无法判断长按保存。统计不识别独立访客，公开接口的事件可能受网络、拦截器和自动请求影响。

Worker 与 GitHub Pages 分开发布。维护现有部署时，在仓库根目录执行以下命令。自行部署需先替换 `analytics/wrangler.jsonc` 中的资源、两端域名及构建开关。口令只通过 Worker Secret 设置，轮换时重新执行第二条命令。

```sh
npx wrangler@4 d1 migrations apply recap-analytics --remote --config analytics/wrangler.jsonc
npx wrangler@4 secret put DASHBOARD_TOKEN --config analytics/wrangler.jsonc
npx wrangler@4 deploy --config analytics/wrangler.jsonc
```

本地运行 `node tools/analytics-preview.mjs`，打开 [模拟看板](http://127.0.0.1:8791/) 并输入 `demo`。预览使用启动时生成的内存数据，不连接 Cloudflare。正式看板仍然使用原有的 Worker Secret。升级已有站点时先执行新增迁移，再部署 Worker，无需重新设置口令。

按分钟保留约 48 小时的访问计数，按小时保留约 90 天的访问、打开、末屏、封存和导出计数，每小时清理过期数据。每日汇总长期保留，旧日报无法还原分时明细。每次页面访问更新一条日计数、六条独立维度计数及分钟、小时计数。其他主要动作更新小时和日计数，中间章节只更新日计数。可在 D1 Metrics 查看实际读写行数。

趋势图含进行中的时段。滚动比较使用最近两个等长且已结束的时段，今天与昨天比较到相同的完整分钟，历史日期与前一天比较。个人胶囊包括个人链接和 JSON 导入，公开示例与远程报告单独统计。每 60 秒自动刷新仅更新趋势及近 30 分钟访问量，隐藏页面时暂停。

Worker 关闭调用日志，限流使用每分钟变化的临时密钥摘要，不写入 D1。统计失败不会阻塞报告渲染。
