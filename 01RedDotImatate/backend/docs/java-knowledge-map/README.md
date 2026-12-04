# 从一次操作看 Java 后端架构

直接双击 `index.html`。页面只引用同目录的 `styles.css` 和 `app.js`，无网络依赖；演示数据全部在浏览器中模拟，不连接项目接口或数据库。

## 内容依据

- 2026-12-02 的项目对话《12.2》：从搜索 Mapper、Param、Row、VO 到游标、FULLTEXT、历史和前端调用。
- 2026-12-03 工作区现有代码：`backend/src/main/java/com/community/web/v1/search`、`backend/src/main/resources/mapper/SearchMapper.xml`、`yu-island-app/src/pages/index/search`，以及点赞、发现流和私信实现。
- `../搜索功能后端实现方案.md` 是实施时的方案文档，其中部分“本期范围”尚未落地。本页用“已实现 / 仅讨论 / 待验证”区分。
- JavaGuide 仅作学习目录；Spring、MyBatis、MySQL、Redis 的细节链接指向官方文档。

## 文件

- `index.html`：独立页面结构。
- `styles.css`：浅色蓝灰信息图样式与响应式布局。
- `app.js`：关系图、链路说明、学习路线和三种离线演示。
- `verify.cjs`：可选 DOM 交互检查；运行时需另行安装 `jsdom@26`，页面本身不需要它。

## 修改数据

`app.js` 中的 `nodes`、`edges`、`chains`、`curriculum`、`roadmap` 和 `evidence` 是页面内容。`makeDemo()` 构造模拟步骤；`sampleNotes` 是虚构笔记数据。

## 验证重点

打开页面后检查关系图节点详情、六个链路按钮、六条链路步骤按钮，以及三个演示的“重新开始 / 下一步”。
