# 任务：按 json-canvas 规范校验并修正 canvas

工作目录：C:/Project/imitate-RedDot/yu-island-app

## 1. 先读 skill
C:/Project/imitate-RedDot/yu-island-app/.gemini/skills/json-canvas/SKILL.md
（含 references/EXAMPLES.md）

## 2. 处理对象
C:/Project/imitate-RedDot/yu-island-app/src/pages/note/docs/note图.canvas

## 3. 要做的事
1. 按 skill 的 Validation Checklist 逐项检查并就地修正：id 唯一；边引用都存在；各类节点必需字段齐全
   （text / file / url）；type、fromSide、toSide、fromEnd、toEnd、color 合法；JSON 可解析；文本里用 \n 而不是字面 \\n。
2. 排版体检：节点跑到 group 外面、group 互相重叠、边标签压住节点时，只调整坐标，不改文案。
3. 语义体检：不删节点、不合并分组、不把具体边标签改成泛化词。
4. 修完用 node 验证一次，确认节点数、连线数以及每条边的两端都能对应到节点。

## 约束
- 只改这一个 .canvas 文件。
- 无法判断的地方保持现状，并在最终回复里列出「需要人工确认」的条目。
