# 2026 年度胶囊

*A year of your AI chats, sealed in an annual capsule.*

从你和 AI 的对话出发，听听这一年来发生在你身上的故事。

[查看公开示例](https://recap.agent-capsule.ai/#sample) · [导入已有 JSON](https://recap.agent-capsule.ai/)

---

## 胶囊里会有什么

**年度胶囊**能把你和 AI 一整年的聊天记录，整理成一份年度回顾、一封写给你的长信，以及值得收藏与分享的海报。

打开年度胶囊，你会重温这一年的时间与节律，回想起半年前做过、但可能早已遗忘的事；你会重新发现自己的变化与锋芒，在跨越时间的对话里看见自己的成长；你会收到一封年末长信，里面装着 AI 对你的回望与问候。

这个项目是我们在 Personal AI 上的初步尝试，探索在一个人的 Context 里，能发现怎样的新可能。

如果你觉得年度胶囊给了你一点点继续前行的力量，欢迎把它分享给你的朋友！

也欢迎进一步了解年度胶囊背后的支持项目 **[Agent Capsule](https://github.com/agentcapsule/agent-capsule)**——我们会持续打磨，探索更多可能。

<a id="快速安装"></a>
## 如何安装

需准备支持 Skill 的 AI Agent（如 Claude Code、Codex、Antigravity 等）。

### 方式一：通过提示词交由 Agent 安装

在你的 AI Agent 中打开新会话，并发送以下指令：

```text
请帮我安装 GitHub 仓库 agentcapsule/recap 中的 capsule-recap 技能（可执行 npx skills add agentcapsule/recap --skill capsule-recap -g；如本机未安装 Node.js 22.13 或更高版本，请先引导我安装）。安装完成后，按技能说明引导我生成 2026 年度胶囊。
```

- **首次生成**：Agent 会检查 Agent Capsule CLI（`cap`）与配套 Skill；如有缺少，会在说明安装内容并征得同意后安装，随后按你确认的范围采集一次（可选仅本机、本机加指定 SSH 设备，或本机加全部已配置的具体 SSH 设备）。未经授权不会连接任何远程设备。
- **重新唤起**：部分客户端在首次安装技能后需要新建会话方可生效；如当前会话未自动继续，可新建对话输入 `/capsule-recap`（Claude Code）或 `$capsule-recap`（Codex）启动生成。

### 方式二：通过命令行手动安装

1. 在终端全局安装 Skill（无需克隆本仓库或安装前端依赖）：

   ```sh
   npx skills add agentcapsule/recap --skill capsule-recap -g
   ```

2. 用 Agent 打开一个新会话。使用 `/capsule-recap` 这个skill 即可开始。

### 进阶选项

- **使用已有快照**：在指令后指定包含 `manifest.json` 的目录或其上一级导出目录，可跳过 Agent Capsule 安装与采集，例如：

  > 用 `/path/to/export` 中的聊天记录生成我的 2026 年度回顾

- **局部重写与自定义交付**：生成后可随时要求单页重写（例如「只重写『我眼里的你』，保持其他页不变」）；若仅需本地留档，可要求「只交付 JSON，不生成链接」。
- **网页端对话历史**：网页登录的 ChatGPT、Gemini 聊天记录不会自动采集；如需纳入，可自行导出后交由 Capsule 导入，详见 [来源与采集说明](skills/capsule-recap/references/collection.md)。

### 打开与收藏

生成完成后，Agent 默认在对话中提供三个入口：

1. **点击打开我的 2026 年度胶囊** — 直接在浏览器查看专属回顾。
2. **查看完整网址（TXT）** — 打开 `link.txt`，复制整行网址即可在手机浏览器中打开。
3. **获取可导入的报告（JSON）** — 妥善保留 `report.json`，随时可在 [首页](https://recap.agent-capsule.ai/) 选择「导入 JSON」重新打开。

阅读过程中，可在信件页保存**信件长图**，或在封存页保存 **摘录海报**。

> 收到他人分享的个人链接时，直接打开完整网址即可（保留 `#v2:` 及之后的全部字符）；已有 `report.json` 时，在 [首页](https://recap.agent-capsule.ai/) 选择「导入 JSON」即可浏览。

## 隐私与安全

我们**不会以任何形式**收集、上传或接触你的对话内容和个人数据。

你打开的 [recap.agent-capsule.ai](https://recap.agent-capsule.ai/) 是纯静态部署的网页，无论是导入 JSON 还是打开链接，内容都只在你的浏览器本地解码渲染；网址中 `#v2:` 后的片段不会随网络请求发往任何服务器。

Skill 中的统计、校验和链接生成全部在本地运行，不会上传报告。我们也在写作规则里做了约束，避免生成内容暴露密钥、本机路径、真实姓名或敏感私事。

但是，通过 Agent Capsule 采集时，本机会保存明文聊天记录，请妥善保管私有目录，避免同步到公开位置。

所有写作由你本机使用的 AI Agent 完成，被读取的聊天片段会发送给你所选用的模型服务商（进入当前模型上下文）。

**个人链接本身并没有被加密**。`#v2:` 开头的个人链接完整包含了这份回顾的全部文字，打开后会留在浏览器地址栏和历史记录中，复制后也会停留在剪贴板里，任何拿到完整链接的人都能阅读其中的内容。**公开分享时，请优先分享海报或信件长图，不要公开发布个人链接、含完整地址栏的截图或终端输出。**

## 项目构成

这个仓库由「写作技能」和「静态网页」两部分组成，平时只需安装 Skill 就能完整使用：

```text
recap/
├── skills/capsule-recap/   # 写作与本地工具：Agent Skill、分章节 Prompt、统计校验与链接脚本
├── src/ & index.html       # 静态网页播放器：手机优先的暗房光学胶囊 H5（含长图与海报导出）
├── examples/ & schema/     # 示例与协议：公开虚构示例「小满的 2026」与 Capsule v2 数据规范
└── tools/                  # 本地打包工具：将报告打包为离线单文件 HTML 或编码链接
```

如果你想克隆仓库本地开发或了解具体的代码细节，请参阅 [开发与部署指南](docs/DEVELOPMENT.md)。

## 致谢

- **[Agent Capsule](https://github.com/agentcapsule/agent-capsule)**：提供跨客户端的本地聊天归档与历史检索能力，让分散在不同工具里的一年对话得以汇集到一处。
- **体验与反馈**：感谢所有参与早期内测、提出改进建议以及为本项目贡献代码的伙伴。

## 许可

项目代码采用 [MIT 许可](LICENSE)。