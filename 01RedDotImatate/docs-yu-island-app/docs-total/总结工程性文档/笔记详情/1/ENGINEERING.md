# 笔记详情工程说明

本文件记录详情页、评论区、分享和首页同步的实际工程边界。代码改动先按本文件判断职责，再检查 `AGENTS.md`。

## 页面职责

`src/pages/note/index.vue` 是详情页容器，负责：

- 详情读取、加载错误、重试和页面生命周期。
- 点赞、收藏、关注、删除笔记、修改可见范围的接口调用。
- `useNoteStore` 的首页卡片同步和个人笔记版本通知。
- 返回键、视频暂停、弹层状态和评论区控制。
- 依赖页面实例的正文高度测量。

详情页专用的接口编排不抽成 composable。只有出现第二个页面复用同一套响应式流程时才考虑抽取。

## 业务组件

| 文件                                   | 职责                                     | 通信                                     |
| -------------------------------------- | ---------------------------------------- | ---------------------------------------- |
| `common/NoteNavbar.vue`                | 作者信息、关注、分享、权限和删除菜单     | 通过语义事件通知页面                     |
| `common/NoteDetailContent.vue`         | 标题、正文折叠、话题、地点和时间         | `props` + `toggle-content`               |
| `common/NoteInteractionToolbar.vue`    | 评论、点赞、收藏和计数                   | `props` + `comment` / `like` / `collect` |
| `common/NoteVisibilitySheet.vue`       | 三档可见范围和当前选中态                 | `props` + `select` / `close`             |
| `common/NoteShareSheet.vue`            | 好友多选、发送卡片、复制口令、海报和收藏 | 局部短状态 + 分享事件                    |
| `media/components/CommentSection.vue`  | 一级评论、回复、分页、删除和评论点赞     | 事件 + `ref` 完成回流                    |
| `media/components/NoteDetailVideo.vue` | 视频播放、暂停、失败和重试               | 页面传入状态，窄 `ref` 控制              |

组件只负责一个完整业务区块。页面持有真实业务状态，组件通过 `props` 接收值，通过 `emit` 表达动作。

## 工具函数与 composable 边界

纯输入输出逻辑放 `src/utils`。详情时间格式化已经从页面移到 `src/utils/format.ts` 的 `formatNoteTime()`。

`measureContent()` 留在页面，因为它依赖页面实例、`nextTick`、选择器查询和正文折叠状态。

接口调用、Store 同步、页面返回和权限判断留在页面。不要为了减少文件行数创建 `useNoteDetail.ts`。

## 评论操作回流

```text
comment.vue
  -> emit 删除或点赞意图
commentSection.vue
  -> 调用评论 API
接口成功
  -> commentRef.deleteComplete / likeComplete
先更新当前列表
  -> 重新拉取已加载页校准分页和计数
```

删除一级评论会先移除整楼，再重新拉取用户已经打开的评论页。点赞先保存旧状态，失败后恢复心形和数量。

## 可见范围接口

接口契约是：

```http
POST /api/note/updateVisibility
Content-Type: application/json

{"noteId":681,"visibility":2}
```

`0` 表示公开，`1` 表示仅自己可见，`2` 表示互关可见。API 模块使用字符串 JSON 保留长整型 `noteId` 精度。请求成功后页面更新详情状态，失败保留原选项。

如果出现“请求方法不支持 POST”，先检查 `.env.development.local` 的后端地址。`http/interaction.http` 和 App 的 `VITE_APP_API_BASE_URL` 必须指向同一套已部署该路由的后端。

## 首页虚拟列表

首页虚拟列表由 `HomeFeedView.vue` 决定可视卡片范围。卡片内部不再额外使用 `t-image lazy`，避免断网恢复后必须滚动才触发图片加载。

信息流列数据变化时不再递增全局 `renderRevision`。可视卡片使用 `noteId + cover.url` 作为 key，点赞、收藏和评论数变化会复用卡片节点，封面地址变化时才重新挂载图片节点，避免互动后屏闪。

详情页的点赞、收藏、评论数和删除状态通过 `useNoteStore` 按账号与笔记 ID同步到首页卡片和缓存，不重新拉整页，也不重置滚动位置。

## 分享面板

- 好友区只展示互关且未拉黑用户，支持横滑和多选。
- 好友区使用 `inline-flex + max-content` 撑开内容宽度，并在 `scroll-view` 层处理触摸事件，避免弹层手势拦截横向滚动。
- 每个收件人使用独立 `clientMsgId`。
- 部分发送失败时只保留失败用户，重试沿用原消息 ID。
- 复制口令、生成分享图、保存海报和收藏已接通。微信好友和朋友圈链接分享读取微信 provider，并使用 `VITE_SHARE_PREVIEW_BASE_URL` 生成预览地址。
- 微信好友和朋友圈入口暂作禁用占位，等待可用渠道配置。

## 本轮新增与修改

- 新增 `common/NoteDetailContent.vue`。
- 新增 `common/NoteInteractionToolbar.vue`。
- 新增 `utils/format.ts::formatNoteTime`。
- 详情页模板缩短，保留页面级接口和状态。
- 评论删除改为成功后立即更新，再后台按已加载页校准。
- 评论点赞失败恢复旧状态。
- 首页虚拟列表修复断网刷新后图片不自动出现的问题。
- 接入笔记可见范围接口并记录后端地址不一致的排查方法。

## 验证命令

```text
npm run type-check
npm run lint
npm run build:app
node scripts/check-note.mjs
node scripts/check-feed.mjs
```

## 可复用提示词

```text
请按现有项目规范整理 Vue 页面。页面容器继续持有页面级状态、接口请求、权限、路由、Store 同步和生命周期。业务组件只负责一个完整 UI 区块，通过 props 接收数据，通过 emit 发出用户动作，不直接修改父组件核心状态。纯格式化和计算放 utils。只有带响应式状态、生命周期且确实被多个页面复用的逻辑才放 composables。页面专用的接口编排、DOM 测量和返回键逻辑留在页面。先检查现有组件和工具函数，避免为了减少行数制造抽象。先列状态归属和通信链路，再按最小范围实现，最后给出验证结果。
```
