# 相处刻度与十二个月 · rhythm

让人先感到时间的长短，再看见哪一段日子聊得最密。统计量严格取自 `facts`，不杜撰数字。

**取证**：引用 `facts.activeDays`、`facts.sessions`、`facts.turns`、`facts.streak`、`facts.gap`、`facts.months`、`facts.first`、`facts.last`、`facts.coverage`。活跃日按本地自然日去重；连续天数包含首尾。`gap` 是前后两个活跃日之间完全没有发言记录的整天数，不含端点，不把年初年末当空档。如要在 `note` 里用一句话点出峰值月在忙什么，须用 `--month` 核查对应月份记录并收录相关 `refs`；仅做数值点评则只用 `facts`。

**成稿**：按[约定](../references/contract.md)返回 `type: "rhythm"`：

- `activeDays`、`sessions`、可选 `turns`：原样取自 `facts`。
- `streak`、`gap`：原样取自 `facts`（没有则填 `null`）。
- `monthDays`：长度固定 12 的数组（1 月在下标 0），取 `facts.months` 中的 `days`；`first` 至 `last` 之外的整月标 `null`，区间内没有记录填 `0`。峰值月由前端自动计算，不额外输出。
- `note`（可选，≤140 字）：用温柔克制的一句话点出峰值或节律转折；不猜离开的原因，首尾月份不完整时不误写为全年沉默。

**复核**：没有活跃日则 skip。组装脚本会逐项核对数值与 `facts` 完全一致。
