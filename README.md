# Capsule 2026

手机优先的静态年度回顾。整个网页使用同一个 Three.js 场景，内容来自一份 JSON。需要支持 WebGL 2 的现代浏览器，普通设备使用统一渲染设置。没有外部字体、在线模型、账户或统计脚本。

## 从聊天生成内容

将 [capsule-recap/SKILL.md](skills/capsule-recap/SKILL.md) 作为 Agent 入口。可直接要求「用指定的 Capsule 导出生成 2026 回顾」，或「只重写 grep，保持其他页不变」。脚本只做本地取证、统计和组装，不自动调用模型。操作和 JSON 片段见[输入输出约定](skills/capsule-recap/references/contract.md)。

| 板块 | 网页内容 / 独立 Prompt | 主要依据 |
| --- | --- | --- |
| 一、时间与工作区坐标 | [年度目录树](skills/capsule-recap/prompts/topics.md) | 3–5 个反复出现的具体目标 |
| | [相处刻度与十二个月](skills/capsule-recap/prompts/rhythm.md) | 活跃日、会话、连续与间隔、12 个月柱值 |
| | [生物钟与深夜时刻](skills/capsule-recap/prompts/clock.md) | 24 小时分布、深夜、最密集的一天 |
| 二、协作默契与思维版图 | [注意力光谱](skills/capsule-recap/prompts/seasons.md) | 3–4 个主题按月交叠与回返 |
| | [常说的话](skills/capsule-recap/prompts/grep.md) | 原文命中与归纳句式分开计数 |
| | [Deepest Loop](skills/capsule-recap/prompts/deepest-loop.md) | 同一会话、同一目标的有效跟进 |
| 三、人的变化与锋芒 | [最大的变化](skills/capsule-recap/prompts/change.md) | 同类任务，前后两次选择 |
| | [最难得的特质](skills/capsule-recap/prompts/trait.md) | 不同场景，相同选择 |
| | [没有聊到的生活](skills/capsule-recap/prompts/wish.md) | 从已知细节写愿望，不推断私生活 |
| | [想提醒或反驳的话](skills/capsule-recap/prompts/pushback.md) | 原主张、反例与下一次的替代做法 |
| | [小悬念和明年期待](skills/capsule-recap/prompts/unfinished.md) | 1–2 件事的最后进展与后续核查 |
| 四、给你的一封信 | [信件](skills/capsule-recap/prompts/letter.md) | 从原始证据独立写信 |

展示顺序由 [order.json](skills/capsule-recap/order.json) 指定，模块 ID 与位置无关。各页只消费同一份快照和元信息，互不读取成稿。图表数据与证据只留在私有片段中，网页 v1 使用文字版。用 `node --test tests/recap.mjs` 可在没有前端依赖时单独测试内容工具。

## 直接打开

- `dist/index.html` 是可独立打开的公共版。没有 URL 片段时使用 `examples/sample.json` 中的虚构城市录音故事。
- `local/demo.html` 是带有个人数据的独立预览。首次打开会在本地把内容放入地址的 `#` 片段，随后使用和公共版相同的解码器。
- 打开右上角目录可以跳转、导入 JSON 或导出当前数据。导入后会改变本页 URL。在 HTTP(S) 环境还可以复制个人链接。
- 上下滑动或点击底部箭头翻页。长文可独立滚动，在全文末尾封存或从菜单跳转。拖动胶囊可旋转。音频默认关闭。
- 结尾可切换胶囊海报或各条摘录，保存 1080 × 1440 PNG。系统支持分享文件时会显示分享按钮。手机内置浏览器也可以长按预览图。

## 开发与构建

使用 Node.js 22.13+ 或更新的 LTS 版本。项目包含依赖锁文件。

```sh
npm ci
npm run dev
npm run build
npm test
npm run test:browser
```

浏览器测试调用已安装的 Chrome，用软件 WebGL 验证画面变化、翻页、海报和错误恢复。截图写入 `test-results/`。重新构建后执行以下命令可以生成个人版并测试。

```sh
npm run demo -- local/your-2026.json
npm run test:browser -- local/your-2026.json
```

`npm run demo` 会改写 `local/demo.html` 和 `local/link.txt`，原始 JSON 保留。只需生成其他人的链接时，可指定目标基址，命令仅输出文本，不上传数据。

```sh
npm run encode -- examples/sample.json https://agent-capsule.ai/2026/
```

## 数据接口

以 `examples/sample.json` 为起点。格式约束见 `schema/capsule-v1.schema.json`，从 `src/model.ts` 在构建时生成。语言为简体中文。

| 字段 | 内容 |
| --- | --- |
| version, year | 协议版本 1 和四位年份 |
| recipient, author | 均使用 name 表示显示名称 |
| appearance | 可选。seed 改变内部波纹，accent 选择 azure、jade 或 amber |
| cover | title 和可选 subtitle |
| chapters | 1 至 24 段内容，可重复、排序或删减 |
| letter | ISO 日期 date、称呼 salutation、段落数组 paragraphs、署名 signature |
| posters | 1 至 6 条 text，每条最多 88 字。只收录愿意放在海报中的句子 |

每个章节都包含 type、title 和可选的 note。新增章节无需编写代码。

| type | 内容字段 |
| --- | --- |
| overview | items，1 至 5 个 label 与 text 组合，可用于数字或主题 |
| timeline | items，2 至 12 个条目，保留输入顺序 |
| comparison | items，恰好两个条目，胶囊随之打开 |
| quote | quote 和可选 label |
| conversation | messages，每项含 role（reader 或 author）和 text |
| narrative | paragraphs，1 至 6 段文字 |

文字按纯文本渲染，不接受 HTML。信件段落可用单独一行的 `***` 分隔，用 `> ` 起始表示引用，整段加粗使用 `**文字**`。这些标记在导出的原始信件中保留。

## 发布与隐私

只将 `dist/index.html` 放在静态站点的 `/2026/` 路径。不要发布项目根目录、`local/`、`test-results/` 或个人版预览。这里的域名是链接示例，构建不会修改 DNS 或执行任何部署。

URL 结构为 `#v1:<Base64URL(Gzip(UTF-8(JSON)))>`，不带填充等号。限制解压后 256 KiB，解码时校验 Gzip CRC 和数据结构。URL 片段不随普通 HTTP 请求发送，但数据没有加密。所有拿到完整 URL 或个人预览文件的人都能阅读内容，链接也可能保留在历史记录或剪贴板里。长链接在消息软件中可能截断。公开传播时请先检查海报上的文字，优先分享图片。
