# 笔记详情工程说明

本文件记录详情页、评论区、分享、媒体和首页同步的工程边界。代码改动先按本文件判断职责，再检查 `AGENTS.md`。

## 页面职责

`src/pages/note/index.vue` 是页面容器，负责详情读取、错误和重试、页面生命周期、接口调用、权限、Store 同步、返回键、视频暂停、弹层联动和正文 DOM 测量。

详情页专用的接口编排不抽成 composable。只有出现第二个页面复用同一套响应式流程时才考虑抽取。

## 业务组件

| 文件 | 职责 | 通信 |
| --- | --- | --- |
| `common/NoteNavbar.vue` | 作者信息、关注、分享、权限和删除菜单 | 语义事件通知页面 |
| `common/NoteDetailContent.vue` | 标题、正文折叠、话题、地点和时间 | `props` + `toggle-content` |
| `common/NoteInteractionToolbar.vue` | 评论、点赞、收藏和计数 | `props` + `comment` / `like` / `collect` |
| `common/NoteVisibilitySheet.vue` | 三档可见范围和当前选中态 | `props` + `select` / `close` |
| `common/NoteShareSheet.vue` | 好友多选、卡片发送、口令、海报和收藏 | 局部状态 + 事件 |
| `media/components/CommentSection.vue` | 一级评论、回复、分页、删除和评论点赞 | 事件 + `ref` |
| `media/components/NoteDetailVideo.vue` | 视频播放、暂停、失败和重试 | 页面状态 + 窄 `ref` |

页面持有真实业务状态，组件通过 `props` 接收值，通过 `emit` 表达动作。

## 工具函数与 composable

纯输入输出逻辑放 `src/utils`。详情时间格式化使用 `src/utils/format.ts::formatNoteTime`。

`measureContent()` 依赖页面实例、`nextTick`、选择器查询和折叠状态，继续留在页面。

接口调用、Store 同步、页面返回和权限判断继续留在页面，不为了减少文件行数新增 `useNoteDetail.ts`。

## 评论操作回流

```text
comment.vue
  -> emit 删除或点赞意图
commentSection.vue
  -> 调用评论 API
接口成功
  -> deleteComplete / likeComplete
先更新当前列表
  -> 按已加载页重新 fetch 校准分页和计数
```

删除一级评论先移除整楼，评论点赞失败恢复旧状态。

## 可见范围接口

```http
POST /api/note/updateVisibility
Content-Type: application/json

{"noteId":681,"visibility":2}
```

`0` 是公开，`1` 是仅自己可见，`2` 是互关可见。API 层发送 JSON 字符串，保留长整型 `noteId` 精度。若出现“请求方法不支持 POST”，先检查 `.env.development.local` 的后端地址是否指向已部署该路由的服务。

## 首页虚拟列表

`HomeFeedView.vue` 负责虚拟列表的可视范围。卡片不再额外使用 `t-image lazy`，避免断网恢复后必须滚动才触发图片加载。可视卡片使用 `noteId + cover.url` 作为 key，互动数据更新时复用节点，封面地址变化时才重新挂载。

详情页的点赞、收藏、评论数和删除状态通过 `useNoteStore` 按账号和笔记 ID同步首页卡片与缓存，不重新拉整页，也不重置滚动位置。

## 图片失败状态与相册手势

`AppImage.vue` 的失败占位默认阻止触摸冒泡，避免普通可点击卡片中的失败图片误触发父层操作。

详情相册通过 `:pass-touch-through="true"` 覆盖默认行为，让失败占位层的 `touchstart` 和 `touchend` 继续传到 `NoteImageGallery`。否则图片加载失败时，外层分页器收不到完整手势，左右滑动会失效。

重试按钮仍使用 `@click.stop`，只阻止按钮点击触发外层点击，不影响相册滑动。

## 分享面板

- 好友区展示互关且未拉黑用户，支持横滑和多选。
- 好友横滑区域在 `scroll-view` 上处理 `touchmove`，好友内容层使用 `inline-flex + max-content` 撑开滚动宽度；按钮点击态保持透明，不产生额外阴影。
- 每个收件人使用独立 `clientMsgId`，部分失败时只重试失败的人。
- 复制口令、生成分享图、保存海报和收藏已接通。海报入口会带 `refresh=true` 请求后端重新生成。
- 微信好友和朋友圈在配置 `VITE_SHARE_PREVIEW_BASE_URL` 且检测到微信 provider 后启用链接分享。

## 本轮重要改动

- 新增 `NoteDetailContent.vue` 和 `NoteInteractionToolbar.vue`。
- 抽离 `formatNoteTime()` 到 `src/utils/format.ts`。
- 评论删除改为成功后立即更新，再按已加载页校准。
- 评论点赞失败恢复旧状态。
- 首页虚拟列表修复断网刷新后图片不自动出现。
- 可见范围接口接入并记录后端地址不一致的排查方法。
- 图片失败占位支持详情相册触摸透传，修复失败图片无法滑动。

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
