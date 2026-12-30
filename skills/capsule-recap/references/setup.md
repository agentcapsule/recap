# 准备 Agent Capsule（`next`）并委派收集

若用户已直接指定离线历史目录（含 `index.sqlite` 或 `manifest.json`，或其上一级目录），将其作为 `$SRC` 跳过本页，直接进入 [写作与交付约定](contract.md)。若用户只要求将已有 `report.json` 转为链接，直接跳到交付。

## 沙盒与权限

客户端聊天目录、`~/.capsule/history` 索引、网页采集本地接收服务以及交付阶段的本机短链跳转服务（`link.mjs --reply`）均需要工作区沙盒外权限。执行 `cap`、`npm` 与 `link.mjs --reply` 时须在工作区沙盒外运行（例如 Antigravity 从首次调用起设置 `BypassSandbox: true`，Codex 请求 `require_escalated`，Claude Code 跳出 `/sandbox`），避免将沙盒拦截误判为 `ENOENT`、无记录或端口无法访问。权限被拒时停止并简短说明，尊重用户选择。

## 1. 检查并升级 `agent-capsule` 到 `next`

优先使用已安装的托管启动器 `~/.capsule/bin/cap`（Windows 为 `cap.cmd`），其次检查 `PATH` 中的 `cap`（可用 `npm ls -g agent-capsule --depth=0` 辅助核实，避免误用同名程序）。

- **未安装**：向用户说明需要全局安装 `agent-capsule@next` 并配置客户端 Skill；获准后依次运行：
  1. `npm install -g agent-capsule@next --no-fund --no-audit`
  2. `cap setup --json`
  3. `cap doctor --json`
- **已安装**：先运行只读版本检查 `cap update --check --next --json`（旧版 CLI 无 `update` 子命令时，用 `cap --version --json` 对照 `npm view agent-capsule@next version`）。
  - 若落后于最新 `next` 版本，告知当前版本与目标版本并征得同意后更新：
    - 运行 `cap update --yes --next --expected <VERSION>`（旧版则 `npm install -g agent-capsule@<VERSION> --no-fund --no-audit` 并运行 `cap setup --json`）。
    - 再单独运行 `cap doctor --json` 核验客户端集成与 `cap` Skill 已同步到最新。
  - 若已是最新 `next`，但 `cap doctor --json` 显示当前客户端尚未安装 `cap` Skill，获准后运行 `cap setup --json`。

## 2. 按 `cap` Skill 的 `recall` 指南完成收集

**不在本技能内重复维护采集命令。** 请直接读取当前客户端已安装的 `cap` Skill 中的 `recall/README.md` 并严格照其执行：

- Antigravity：`~/.gemini/config/skills/cap/recall/README.md`
- Claude Code：`~/.claude/skills/capsule/recall/README.md`
- Codex：`~/.codex/skills/capsule/recall/README.md`（或 `~/.codex/skills/cap/recall/README.md`）
- DSH / Pi：阅读已启用的 `agent-capsule` 插件 / `/cap` 技能随附的 recall 文档

按其中 **年度回顾（year-end review）** 的完整流程执行：
1. 先检查 `cap history --status --json`（必要时结合 `--year YYYY`）了解已有索引与日期覆盖；
2. 需要刷新或扩展来源时，按 `recall/README.md` 做一次性来源选择，覆盖本机编码与办公客户端、可选 SSH 远端，以及可选网页端收集（浏览器插件 / Mac Safari / ChatGPT・Gemini・DeepSeek・办公转写官方导出 ZIP 导入）；
3. 若用户选择补充网页端或导出 ZIP，等对应导入完成（或用户明确选择先用已有记录继续）后，向用户简要交代覆盖的设备、客户端和已知缺口。

收集完成后，以本地历史索引目录（默认 `~/.capsule/history`，也可直接取 `cap recall` 回执或 `cap history --json` 返回的 `directory`）作为 `$SRC`，进入 [写作与交付约定](contract.md)。
