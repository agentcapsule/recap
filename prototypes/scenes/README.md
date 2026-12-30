# 10 屏原始单页 HTML 原型（Scene Sources）

本目录收录了 commit `012c5d7` 中 `src/scenes/compiled/scene01.ts` ~ `scene10.ts` 对应的 **10 个原始独立单页 HTML 原型**，保持与最初本地原型完全一致，便于阅读原始排版、动画实现与后续拆分重构。

## 文件清单

- `01-开场胶囊/index.html`
- `02-飞鸟转场/index.html`
- `03-日月点阵/index.html`
- `04-念头的迁徙/index.html`
- `05-听见你的口头禅/index.html`
- `06-最在意的项目/index.html`
- `07-年初与现在/index.html`
- `08-我眼里的你/index.html`
- `09-写给你的一封信/index.html`
- `10-封存2026/index.html`

每个 `index.html` 都可以直接用浏览器单独打开预览与调试（`10-封存2026/index.html` 中有一条可选回退 `@font-face` 指向 `../胶囊点阵体/CapsuleDotSC-Regular.woff2`，仓库内已随构建资源收录于 `src/assets/fonts/CapsuleDotSC-Regular.woff2`）。

## 如何通过脚本生成 `src/scenes/compiled/`

```bash
node scripts/compile-scenes.mjs
```

转换脚本 [`scripts/compile-scenes.mjs`](../../scripts/compile-scenes.mjs) 会读取本目录下的 10 个 `index.html`：
1. 拆分 CSS / HTML / JS；
2. 去掉重复内联的 `@font-face`，并将样式作用域限定到 `.scene-host[data-sid="XX"]`；
3. 将飞鸟图集统一替换为共享的 `__win.__SHARED_BIRD_ATLAS__`；
4. 注入动态数据与播放器生命周期钩子（`__ctrl`）；
5. 输出到 `src/scenes/compiled/scene01.ts` ~ `scene10.ts` 及 `index.ts`。

> **注意**：在直接运行 `node scripts/compile-scenes.mjs` 覆盖 `src/scenes/compiled/` 之前，请先通过 `git log src/scenes/compiled/` 检查是否已有后续直接提交在编译产物上的改动（例如其他分支上的移动端视口锁定、CTA 居中等修复），避免被旧原型重新生成后覆盖。
