# 选择年度回顾的聊天来源

用户已指定本地快照时，直接把含 `manifest.json` 的目录或其上一级导出目录作为 `$SRC`，离线进入[取证与交付](contract.md)。跳过安装、联网和采集。路径无效时请用户修正，不自行扫描其他位置。

## 确认范围

没有指定快照时，先说明可用已有目录，也可由 Capsule 采集。采集会在本机保存私有明文 JSONL，更新本次清单。远程采集还会通过 SSH 读取远端聊天到本机。年份只限制回顾分析，采集本身可能包含其他年份。交给 Agent 的片段会进入当前模型上下文。

先按下节只读检查环境，把缺少的授权一次问清楚，已有明确授权的部分不重复询问。让用户选已有目录、仅本机、本机加一个指定 SSH 别名，或本机加所有已配置的具体 SSH 别名。需要安装或配置时一并说明下面的改动。安装与采集分别授权，未选定范围就等待，不把「生成回顾」或「所有聊天」当作访问远端的许可。

## 准备 Capsule

1. 检查 `~/.capsule/bin/cap` 或 PATH 中的 Agent Capsule 启动器。可用 `npm ls -g agent-capsule --depth=0` 辅助核对，避免执行或覆盖其他同名程序。下文 `cap` 均指已核实的启动器。
2. 缺 CLI 且获准全局安装时，运行 `npm install -g agent-capsule@latest --no-fund --no-audit`。用 `cap --version --json` 和 `cap recall --help` 确认版本和所需参数。版本不支持、安装失败或权限不足时说明原因，提供已有快照入口，不擅自升级或提权。
3. 用 `cap doctor --json` 检查当前客户端的 `integrations.codexSkill` 或 `integrations.claudeSkill`。缺少 Skill 且获准配置时运行 `cap setup --skills --json`，会写入启动器、Codex 和 Claude Code 的 Skill 及检测到的 Antigravity Skill。检查 `hosts` 中对应的 `status` 是否为 `installed` 或 `already-installed`。新会话才可能显示快捷命令，本次可直接使用返回的 `command`。
4. 原生 Windows 用 `npm.cmd` 和 `cap.cmd`，跳过 `doctor`，根据当前客户端的 Skill 列表及配置回执验证。只有 CLI 可用时也能执行已授权的采集，无需强制安装其他客户端集成。

## 采集一次

按已确认范围只执行一条命令。别名须由用户指定，作为单个参数传入。

| 范围 | 命令 |
| --- | --- |
| 仅本机 | `cap recall --local --json` |
| 本机和一台指定设备 | `cap recall --host "<alias>" --json` |
| 本机和全部已配置的具体 SSH 别名 | `cap recall --json` |

将返回的 JSON 记作 `receipt`。查看 `receipt.status` 和 `receipt.sources`，向用户概述可检索的设备和客户端、可见日期、失败或缺失的来源，不声称覆盖全部聊天。若为 `partial`，明确说明缺口后仅使用可用记录。若为 `failed`、回执无效、没有可检索记录或清单不可用，停止并说明原因，不能沿用旧清单。

以 `receipt.directory` 作为 `$SRC`，确认其 `manifest.json` 后进入[取证与交付](contract.md)。同一份回顾沿用本次清单，检索时不重复采集。

网页端 ChatGPT、Gemini 聊天需要用户从账号导出，另行交给 Capsule 导入。不要索取凭证，也不要直接读取 `.hcapsule` 压缩包。单独导入的记录不自动纳入本次清单，不得覆盖或拼接当前 `manifest.json`。如要纳入其他来源，请用户指定覆盖所需记录的兼容快照。
