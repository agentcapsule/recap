# 生物钟、深夜与最特别的一天 · clock

呈现一张 24 小时节律图、深夜陪伴的刻度，以及最密集那一天的一小段真实现场。最晚的一条和发言最多的一天不一定是同一天。

**取证**：用 `facts.hours` 看每个本地小时的发言量（峰值时段由前端自动推导）。深夜严格取 `[00:00, 05:00)`，`facts.nightDays` 是去重日期数；`facts.latestNight` 比较的是夜间钟面时刻，同秒取较晚日期，按其中的 `ref` 核对那一句。另查 `facts.busiestDay`，用 `--day` 翻完当天的记录：这里定义的是活跃日中用户发言条数最多的一天，不能说成统计异常、工作最久或最晚休息。

**成稿**：按[约定](../references/contract.md)返回 `type: "clock"`：

- `hours`：长度固定 24 的非负整数数组（下标 0–23），原样取自 `facts.hours`。
- `night`：`days` 原样取自 `facts.nightDays`；`latest` 在 `facts.latestNight` 存在时写 `{"date":"YYYY-MM-DD","time":"HH:MM"}`，否则填 `null`。
- `busiestDay`：有足够可安全复述的细节时，写 `{"date":"YYYY-MM-DD","turns":数量,"story":"那天你……"}`（`story` ≤160 字，自然叙述一个能复述的动作或过程，避免替用户脑补屏幕外场景）；样本不足或无可安全复述细节时填 `null`。

**复核**：`refs` 同时收录所用 `facts.*` 字段和 `busiestDay`/`latestNight` 的消息代号。没有发言则 skip。组装脚本会自动核对 `hours`、`night` 与 `busiestDay` 的日期和条数。
