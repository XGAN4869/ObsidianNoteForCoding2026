# 任务：把分析结论画成 Obsidian JSON Canvas

工作目录：C:/Project/imitate-RedDot/yu-island-app

## 1. 先读 skill
C:/Project/imitate-RedDot/yu-island-app/.gemini/skills/frontend-canvas-analyzer/SKILL.md
（同目录 agents/、references/ 一并参考）

## 2. 输入（唯一事实来源）
C:/Project/imitate-RedDot/yu-island-app/src/pages/note/docs/note图.md

需要核对细节时可以读 C:/Project/imitate-RedDot/yu-island-app/src/pages/note 的源码，但不要把 md 里没有的结论加进图里；
有疑问的内容写成「待确认」节点。

## 3. 输出
生成 JSON Canvas 1.0 文件：
C:/Project/imitate-RedDot/yu-island-app/src/pages/note/docs/note图.canvas

## 4. 硬性要求
- 顶层结构 `{"nodes":[],"edges":[]}`；id 用 16 位小写十六进制且全局唯一；每条边的 fromNode/toNode 必须存在。
- 文本节点里的换行用 \n，不要写成字面 \\n。
- 布局：主链路左→右；相连节点水平间距 ≥ 220，行间距 ≥ 160；group 内边距 ≥ 80；坐标取 20 的倍数。
- 边标签必须写清语义：`props:`、`emit:`、`shared state:`、`calls:`、`writes key:` 之类，禁止 data / 交互 这种泛指。
- 颜色语义：用户流 2、页面/组件 5、API 3、store 与缓存 6、重难点与待确认 1。
- 至少覆盖：组件分层、关键链路、跨页共享状态与 Storage、重难点。总节点数控制在 30 个以内。
- 只写这一个 .canvas 文件：不写 md、不写 svg、不改源码。
