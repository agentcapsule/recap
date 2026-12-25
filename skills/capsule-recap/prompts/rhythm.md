# 相处刻度与十二个月 · rhythm

让人先感到时间的长短，再看见哪一段日子聊得最密。只用 facts 计算，不读聊天正文。

**取证**：引用 facts.activeDays、facts.sessions、facts.streak、facts.gap、facts.months、facts.first、facts.last、facts.coverage。活跃日按本地自然日去重；连续天数包含首尾。gap 是前后两个活跃日之间完全没有发言记录的整天数，不含端点，不把年初年末当空档。没有间隔但只有一个活跃日时不写「从没间断」。

**成稿**：按[约定](../references/contract.md)返回 `overview`，建议四项：

- 活跃日与会话数，区别「次会话」和「条发言」。
- 最长连续：写天数和首尾日期。
- 最长间隔：写整天数及前后两次出现的日期。没有整天空档就如实说明，样本不够就省略。
- 月历：按一月至十二月顺序，用短数字和分隔符排活跃天数，范围外用「未覆盖」或在 note 中解释的短横线。note 点出一个有数值支持的峰值或转折，注明首尾月份可能不完整。不要猜离开的原因。

**图表数据**：data.monthDays 为长度 12 的数组，1 月在下标 0；取 months 中的 days，first 至 last 之外的整月标 null，区间内没有记录填 0。data.observed 为 [first,last]。部分缺失时 0 只表示未观察到。没有活跃日则 skip。
