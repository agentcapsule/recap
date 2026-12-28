# Capsule 2026

手机优先的静态年度回顾 H5（暗黑光学胶囊 + 对话流式体验），内容来自一份 **Capsule v2 JSON**。没有外部字体、在线模型、账户或统计脚本。

## 打开年度胶囊

- **收到个人链接**时，直接打开完整网址，保留 `#v2:` 及其后面的所有字符。
- **已有回顾文件**时，在[首页](https://recap.agent-capsule.ai/)选择「导入 JSON」，打开本地生成的 `report.json`。
- **想先体验**时，选择「[查看示例](https://recap.agent-capsule.ai/#sample)」。示例使用虚构数据。

**个人链接包含整份回顾，压缩后未加密。** 复制链接后请仅发给信任的人，公开分享建议使用检查过内容的海报。详见[发布与隐私](#发布与隐私)。

## 快速安装

推荐使用 Node.js 24 LTS。在终端运行下面的命令，按提示选择常用的 Agent 即可全局安装 `capsule-recap`。无需手动克隆仓库或安装前端依赖。

```sh
npx skills add agentcapsule/recap --skill capsule-recap -g
```

在仓库外新建一个私有工作目录，用 Agent 打开。Claude Code 输入 `/capsule-recap`，Codex 输入 `$capsule-recap`。

- **首次生成**时，Agent 会检查 Agent Capsule CLI 和配套 Skill。缺少时会说明安装内容，经同意后安装。再按你确认的范围采集一次，可选仅本机、本机加指定 SSH 设备或全部已配置的具体 SSH 设备。没有授权时不会连接远程设备。
- **已有快照**时，在命令后加上「用 `/path/to/export` 中的聊天记录生成我的 2026 年度回顾」。指定包含 `manifest.json` 的目录或其上一级导出目录即可，跳过 Capsule 安装和采集。

采集会在本机保存明文聊天记录，可能跨多个年份。Agent 读取的片段会进入所用模型的上下文。网页登录的 ChatGPT、Gemini 历史不会自动采集。详见[来源与采集](skills/capsule-recap/references/collection.md)。

生成后，Agent 默认在对话中给出三个入口：

1. **点击打开我的 2026 年度胶囊**
2. **查看完整网址（TXT）**：打开 `link.txt`，复制整行网址到手机浏览器。
3. **获取可导入的报告（JSON）**：保留 `report.json`，可随时在[首页](https://recap.agent-capsule.ai/)选择「导入 JSON」。

链接由本地脚本生成，不会上传报告。链接含完整回顾，请勿公开转发。只想保留文件时可要求「只交付 JSON，不生成链接」。

## 从聊天生成内容

如果已克隆本仓库，也可以跳过全局安装，直接让 Agent 在仓库根目录阅读 [capsule-recap/SKILL.md](skills/capsule-recap/SKILL.md)。脚本需要 Node.js 22.13+。

> 请用 `/path/to/export` 中的聊天记录生成我的 2026 年度回顾，按技能说明将成品保存到 `local/2026/report.json`。

也可以要求 Agent「只重写 phrases，保持其他页不变」。脚本只做本地取证、统计和组装校验，不自动调用模型。操作和 JSON 片段见[输入输出约定](skills/capsule-recap/references/contract.md)。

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

写作前用 `history.mjs <快照目录> --prepare <私有工作目录>` 一次生成年度统计和会话行号清单。Agent 通过 `cap history` 搜索授权来源的索引，或直接查清单内的 JSONL，按原始行号核对证据。组装时再独立读取快照校验。画像每个判断须能在至少两场独立对话中找到依据。MBTI 只是可选猜测，不上分享海报。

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

以 [examples/sample.json](examples/sample.json) 为起点，语言为简体中文。`pnpm build` 从 [src/model.ts](src/model.ts) 生成 [schema/capsule-v2.schema.json](schema/capsule-v2.schema.json)，同时更新 [Skill 自带的 Schema](skills/capsule-recap/references/capsule-v2.schema.json)。

`pnpm test` 会逐字节比对两份 Schema，并校验其内容是否与网页模型一致。修改模型后运行 `pnpm build`，将两份生成文件一起提交。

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

网页在本机浏览器中读取回顾。导入 JSON 或打开个人链接时，整份回顾会出现在地址栏的 `#v2:` 片段里，浏览器可能将其保存在历史记录中。普通 HTTP 请求不会把这个片段发送给站点服务器。

**复制链接会把整份回顾放入剪贴板。** 任何拿到完整链接的人都能阅读其中的引语、画像和信件。请勿公开发布个人链接、含完整地址栏的截图或终端输出。

URL 结构为 `#v2:<Base64URL(Gzip(UTF-8(JSON)))>`，不带填充等号。限制解压后 256 KiB，解码时校验 Gzip CRC 和数据结构。

部署时只将 `dist/index.html` 放在站点根路径。构建会内嵌 [examples/sample.json](examples/sample.json)，请保留虚构示例。不要发布项目根目录、`local/`、`test-results/` 或个人版预览。

## 许可

项目代码采用 [MIT 许可](LICENSE)。随附的 [Space Grotesk 字体](src/assets/fonts/OFL-SpaceGrotesk.txt) 独立采用 [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/)。
