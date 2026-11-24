# 笔记详情模块组件职责与通信分析（Canvas 源文档）

> 分析对象：`src/pages/note`
> 对比基线：`HEAD`（工作区有未提交改动）
> 证据来源：`git status --short`、`git diff HEAD -- src/pages/note`、以及当前工作区文件内容。
> 本文只做分析，不改 `src/` 下业务代码。

## 1. 分析范围与本次改动主线

本次改动共涉及 11 个文件：新增 4 个组件、1 个媒体地址工具，修改 6 个文件。

| 文件 | 变更 | 角色 |
| --- | --- | --- |
| `src/pages/note/index.vue` | 改 | 页面容器 |
| `src/pages/note/common/NoteNavbar.vue` | 改 | 顶部导航业务区块 |
| `src/pages/note/common/NoteDetailContent.vue` | 新增 | 正文展示区块 |
| `src/pages/note/common/NoteInteractionToolbar.vue` | 新增 | 底部互动栏展示区块 |
| `src/pages/note/common/NoteShareSheet.vue` | 新增 | 分享弹层业务区块 |
| `src/pages/note/common/NoteVisibilitySheet.vue` | 改 | 可见范围弹层业务区块 |
| `src/pages/note/media/components/NoteDetailVideo.vue` | 新增 | 视频播放区块 |
| `src/pages/note/media/components/commentSection.vue` | 改 | 评论区容器 |
| `src/pages/note/media/components/comment.vue` | 改 | 评论列表与输入态区块 |
| `src/pages/note/media/utils/noteMediaUrl.ts` | 新增 | 纯工具 |
| `src/pages/note/note-failure.ts` | 改 | 纯分类工具 |

改动主线可以概括为三句话：

1. **页面从「模板 + 样式 + 请求」的混合体，收敛为页面容器**：正文、互动栏、视频、分享从 `index.vue` 拆成独立组件。
2. **状态归属重新划分**：详情数据、提交中标记、弹层开合、失败分类仍归页面；评论分页归评论区；视频播放位置归视频组件；分享临时态归分享弹层；跨页联动新增 `useNoteStore` 回流。
3. **通信方式从「页面内直接调用」变成「props 传值 + emit 传动作 + 窄 ref 传控制权 + store 传跨页共享状态」**，但 `NoteShareSheet` 仍保留了直接请求接口和平台 API 的重逻辑，属于需要标注的边界例外。

## 2. 模块一句话总结

笔记详情页现在是一个「页面容器 + 五个业务区块 + 评论子树 + 跨页 store 通知」的结构：`index.vue` 持有唯一一份详情状态并负责所有写接口编排，子组件只拿展示所需的值、抛出语义化动作；评论分页和视频播放这类「区块内闭环」的状态留在各自组件，跨页面的点赞、收藏、评论数、删除结果通过 `stores/note.ts` 回流到首页流、我的主页和私信卡片。

## 3. 组件分层结论

### 3.1 组件分层表

| 组件 | 文件与位置 | 类型 | 持有的状态 | 接收的数据 | 发出的动作 |
| --- | --- | --- | --- | --- | --- |
| 笔记详情页 | `src/pages/note/index.vue:34-75` | 页面组件 / 容器组件 | `note`、`noteId`、`loading`、`loadError`、`contentExpanded`、`contentOverflows`、`visibilitySheet`、`visibilityPending`、`shareVisible`、`navbarMenuOpen`、`commentOverlayOpen`、`pageVisible`、`confirmation`、`fullscreen`、`likePending`、`collectPending`、`followPending`、`deletePending`；派生 `visibility`、`videoSuspended`、`noteMeta`、`failureView` | 路由参数 `id`（`index.vue:118-125`） | 向下传 props；接收子组件 emit；调用 API、Store、路由；`defineExpose` 不对外 |
| 顶部导航 | `src/pages/note/common/NoteNavbar.vue:14-48` | 业务区块组件 | 菜单开合 `visible`（`NoteNavbar.vue:26`） | `author`、`visibilityLabel`、`followPending`（`NoteNavbar.vue:14`） | `back`、`author`、`follow`、`share`、`visibility`、`remove`、`menu-change`（`NoteNavbar.vue:15-23`）；`defineExpose({ close })`（`NoteNavbar.vue:48`） |
| 正文内容 | `src/pages/note/common/NoteDetailContent.vue:4-18` | 展示组件 | 仅本地文案常量（`NoteDetailContent.vue:15-18`） | `note`、`noteMeta`、`contentExpanded`、`contentOverflows` | `toggle-content`（`NoteDetailContent.vue:11-13`、`:39`） |
| 底部互动栏 | `src/pages/note/common/NoteInteractionToolbar.vue:4-28` | 展示组件 | 仅本地文案与计数格式（`NoteInteractionToolbar.vue:16-28`） | `note`、`likePending`、`collectPending` | `comment`、`like`、`collect`（`NoteInteractionToolbar.vue:10-14`） |
| 分享弹层 | `src/pages/note/common/NoteShareSheet.vue:15-214` | 业务区块组件（边界例外） | `panel`、`shareInfo`、`working`、`sending`、`copied`、`weixinAvailable`、`friends`、`friendsError`、`friendsLoading`、`hasMoreFriends`、`selectedIds`、`sendError`、`nextFriendsPage`、`sendAttempts` | `visible`、`note`、`collectPending`（`NoteShareSheet.vue:15`） | `close`、`collect`（`NoteShareSheet.vue:16`）；内部直接调分享、好友、私信接口 |
| 可见范围弹层 | `src/pages/note/common/NoteVisibilitySheet.vue:4-28` | 业务区块组件 | 仅本地选项与文案常量（`NoteVisibilitySheet.vue:15-24`） | `visible`、`visibility`、`saving`（`NoteVisibilitySheet.vue:4-8`） | `close`、`select`（`NoteVisibilitySheet.vue:10-13`） |
| 视频播放 | `src/pages/note/media/components/NoteDetailVideo.vue:5-41` | 业务区块组件 | `failed`、`attempt`、`initialTime`、`autoplay`、非响应式 `position`（`NoteDetailVideo.vue:11-15`） | `src`、`cover`、`suspended`（`NoteDetailVideo.vue:5`） | `reload`（`NoteDetailVideo.vue:6`）；`defineExpose({ pause })`（`NoteDetailVideo.vue:41`） |
| 图片画廊 | `src/pages/note/media/components/NoteImageGallery.vue:8-43` | 业务区块组件 | 画廊索引、全屏、尺寸、手势状态（由 `useNoteImageGallery` / `useSwipePager` / `useNoteImageGestures` 持有，`NoteImageGallery.vue:11-41`） | `images` | `fullscreen`（`NoteImageGallery.vue:9`）；`defineExpose({ exitFullscreen })`（`NoteImageGallery.vue:43`） |
| 评论区容器 | `src/pages/note/media/components/commentSection.vue:23-286` | 业务区块组件 / 局部容器 | `sort`、`cmData`、`loading`、`loaded`、`loadError`、`hasMoreComments`、`nextCommentPage`、`lastLoadedCommentPage`、`nextReplyPageByRoot`（`commentSection.vue:39-58`） | `articleId`（`commentSection.vue:23-25`） | `comment-created`、`comments-deleted`、`comment-count-synced`、`overlay-change`（`commentSection.vue:27-32`）；`defineExpose` 评论命令（`commentSection.vue:286`） |
| 评论列表与输入 | `src/pages/note/media/components/comment.vue:14-191` | 业务区块组件 | `deleteTarget`、`composerOpen`、`inputText`、`replyTarget`、`keyH`（`comment.vue:30-48`） | `comments`、`loading`（`comment.vue:14-18`） | `delete`、`like`、`load-more-replies`、`submit`、`update:comments`、`overlay-change`（`comment.vue:20-27`）；`defineExpose` 局部命令（`comment.vue:191`） |
| 媒体地址工具 | `src/pages/note/media/utils/noteMediaUrl.ts:3-9` | 纯工具 | 无 | 后端相对地址 | 无；纯函数返回绝对地址 |
| 失败分类工具 | `src/pages/note/note-failure.ts:4-16` | 纯工具 | 无 | `unknown` 异常 | 无；纯函数返回 `NoteFailure` |

### 3.2 页面容器与业务区块的边界结论

- 页面容器承担了页面级 source of truth：`note`（`index.vue:36`）、加载与失败（`index.vue:38-39`）、各写操作的 pending（`index.vue:61-64`）、弹层开合（`index.vue:44-53`）。这些状态会决定提交、路由、缓存恢复和兄弟组件联动，按 skill 的状态归属规则应留在页面容器。
- 正文与互动栏已经变成纯展示区块：`NoteDetailContent` 不请求、不改数据，只渲染并抛 `toggle-content`（`NoteDetailContent.vue:21-66`）；`NoteInteractionToolbar` 只渲染计数与状态并抛 `comment` / `like` / `collect`（`NoteInteractionToolbar.vue:31-70`）。
- 评论子树是完整的局部闭环：分页游标、排序、列表、错误、空态都在 `commentSection.vue` 内部（`commentSection.vue:39-58`、`:60-286`），页面只接收三个计数事件和一个遮罩状态事件。
- 视频组件只负责播放机制，不决定「什么时候该暂停」：`suspended` 由页面根据页面可见性和各弹层开合计算（`index.vue:66-75`），视频组件只消费这个值并暂停、记录位置（`NoteDetailVideo.vue:17-28`）。
- 分享弹层是一个自包含的业务区块：好友列表、口令、海报、私信发送都在内部完成（`NoteShareSheet.vue:18-214`），但它直接调用了 3 个 API 模块和多个平台 API，超出了 skill 对 `common` 业务组件「不藏接口请求」的边界，详见第 11 节。

## 4. 本次改动前后：职责边界、状态归属、通信方式的变化

### 4.1 职责边界变化

| 维度 | HEAD 版本 | 当前工作区 | 证据 |
| --- | --- | --- | --- |
| 正文展示 | 标题、正文折叠、话题、位置时间全部内联在 `index.vue` 模板与样式中 | 拆成 `NoteDetailContent`，样式随组件迁走 | 新模板 `index.vue:404-410`；组件 `NoteDetailContent.vue:21-66`；样式 `NoteDetailContent.vue:68-149` |
| 底部互动栏 | 输入框、点赞、收藏、评论全部内联在 `index.vue`，计数格式函数也在页面 | 拆成 `NoteInteractionToolbar`，计数格式随组件迁走 | 新模板 `index.vue:435-443`；组件 `NoteInteractionToolbar.vue:16-70` |
| 正文是否溢出 | 由页面测量页面模板里的两个节点 | 节点仍由页面查询，但节点实际渲染在子组件里 | 页面查询 `index.vue:93-107`；子组件节点 `NoteDetailContent.vue:30-37` |
| 视频 | 详情页只有图片画廊，没有视频分支 | 新增 `NoteDetailVideo`，`note.type === 2` 时渲染 | `index.vue:389-403`；`NoteDetailVideo.vue:44-70` |
| 分享 | `NoteNavbar` 会 emit `share`，但 `index.vue` 没有监听，点击无行为 | 新增 `NoteShareSheet`，导航菜单的分享项已接通 | 导航 emit `NoteNavbar.vue:38`、菜单项 `:88-92`；页面监听 `index.vue:380` 与 `:453-461` |
| 关注 | 导航里有「关注 / 已关注」按钮，但只有 `@click.stop`，没有动作 | 页面新增 `follow` 监听、确认弹窗、关注/取关接口 | 按钮 `NoteNavbar.vue:63-71`；页面 `index.vue:180-199`、`:376` |
| 删除 | `NoteNavbar` 会 emit `remove`，页面没有监听 | 页面新增删除确认、删除接口、删除后的 store 回流与返回 | 菜单项 `NoteNavbar.vue:108-112`；页面 `index.vue:201-203`、`:241-265` |
| 可见范围 | 页面用独立 `ref<NoteVisibility>('public')`，选择后只改本地并关闭 | 改为从 `note.visibility` 派生，选择后调接口，成功再更新详情 | 派生 `index.vue:46-48`；提交 `index.vue:209-232`；接口 `src/api/modules/note.ts:70-79` |
| 详情加载失败 | `catch` 后只 toast，没有页面级失败态 | 新增 `loadError`、`failureView`、`AppAsyncState`、重试/登录/首页动作 | 状态 `index.vue:38-39`、`:77-85`；加载 `:135-160`；错误视图 `:423-433` |
| 评论区空态 | 页面根据 `note.commentCount === 0` 渲染 `EmptyState` | 空态移到评论区，只有评论真正加载完且为空才显示 | 组件 `commentSection.vue:318-326`；页面不再渲染空态 |
| 点赞失败回滚 | 评论点赞失败只 toast，乐观状态不回滚 | 失败时用 `previous` 回滚 | `commentSection.vue:170`、`:186-188` |
| 删除后刷新 | 删除后固定从第 1 页重拉 | 记录已加载到的页码，逐页校准到用户刚才读到的位置 | `commentSection.vue:54-55`、`:76-99`、`:204`、`:226` |
| 跨页联动 | 详情页不接触 note store | 点赞、收藏、评论数、删除、可见范围变化都写入 note store | `index.vue:154-155`、`:219`、`:244-245`、`:284`、`:290`；`stores/note.ts:22-49` |

### 4.2 状态归属变化

| 状态 | HEAD 归属 | 当前归属 | 判断依据 |
| --- | --- | --- | --- |
| 详情对象 | 页面 | 页面 | 所有写接口都围绕它，多个子组件只读消费；`index.vue:36`、`:142`、`:246` |
| 可见范围 | 页面自建 `ref` | 页面从详情派生 | 避免本地状态与后端不一致；`index.vue:46-48` |
| 正文展开 | 页面 | 页面 | 展开会影响测量和渲染；`index.vue:40`、`:113-116` |
| 正文是否溢出 | 页面 | 页面 | 测量依赖页面实例 `getCurrentInstance`；`index.vue:43`、`:97-99` |
| 点赞 / 收藏 / 关注 / 删除 pending | 页面 | 页面 | 这些标记决定请求互斥和 UI 禁用；`index.vue:61-64` |
| 导航菜单开合 | 导航组件 | 导航组件本地持有，页面只镜像一份 | 本地状态服务局部交互，镜像值只用于暂停视频；`NoteNavbar.vue:26`、`:46`；`index.vue:50`、`:378` |
| 评论输入/删除确认开合 | 评论组件 | 评论组件本地持有，逐层上报为 `overlay-change` | 只影响评论区块和视频暂停；`comment.vue:38-41`、`commentSection.vue:316`、`index.vue:420` |
| 评论分页 | 评论区 | 评论区 | 只对评论列表有意义；`commentSection.vue:51-58` |
| 分享临时态 | 无 | 分享弹层 | 只对当前分享面板有意义；`NoteShareSheet.vue:18-33` |
| 视频播放位置 | 无 | 视频组件 | 依赖视频实例和播放事件；`NoteDetailVideo.vue:11-32` |

### 4.3 通信方式变化

| 链路 | HEAD | 当前 |
| --- | --- | --- |
| 正文展开 | 页面模板内直接 `@click="toggleContent"` | 子组件 `emit('toggle-content')`，页面处理（`NoteDetailContent.vue:39` → `index.vue:409`） |
| 点赞 / 收藏 | 页面模板内直接 `@click="fetchLike"` / `fetchCollect` | 子组件 emit `like` / `collect`，页面执行（`NoteInteractionToolbar.vue:41`、`:56` → `index.vue:441-442`） |
| 评论输入 | 页面直接调 `commentSectionRef.openComposer()` | 互动栏只 emit `comment`，页面再调评论区的 `defineExpose`（`NoteInteractionToolbar.vue:33` → `index.vue:440`、`:268-270`） |
| 评论区计数 | 页面直接改 `note.commentCount` | 评论区 emit `comment-count-synced`，页面统一写详情与 store（`commentSection.vue:110` → `index.vue:281-285`） |
| 菜单开合 | 未上报 | 导航 `watch(visible)` emit `menu-change`（`NoteNavbar.vue:46`） |
| 评论遮罩 | 未上报 | 评论组件 → 评论区 → 页面三级 emit（`comment.vue:41` → `commentSection.vue:316` → `index.vue:420`） |
| 视频暂停 | 无视频 | 页面用计算属性传 `suspended`，同时保留 `ref.pause()` 命令式入口（`index.vue:66-75`、`:395`；`NoteDetailVideo.vue:22-28`、`:41`） |
| 跨页同步 | 无 | `useNoteStore.recordFeedChange` / `markMyNotesChanged`（`stores/note.ts:31-46`） |

## 5. 项目级节点表

| 项目级节点 | 在笔记链路中的职责 | 证据 |
| --- | --- | --- |
| `App.vue` | 启动主题恢复、系统主题监听、登录守卫、全局 socket；不持有笔记业务状态 | `App.vue:56-76`、`:100-124` |
| `useAppearanceStore` | 提供 `themeClass` 与图标后缀；页面根节点必须绑定 `themeClass` | 页面 `index.vue:368`；导航 `NoteNavbar.vue:24`、`:27`；`App.vue:23`、`:56-62` |
| `useNoteStore` | 跨页共享「信息流笔记变更」和「我的笔记版本号」；不存详情页局部状态 | `stores/note.ts:22-49` |
| `useUserStore` | 通过 `isLoggedIn` / `profile.id` 派生 `accountKey`，用于丢弃切换账号后迟到的写回 | `stores/note.ts:24-25`；页面 `index.vue:137`、`:189`、`:213` |
| 首页信息流 | 消费 `feedChanges`，把详情页的点赞、收藏、评论数、删除结果合并进列表与缓存 | `pages/index/feed/composables/useHomeFeed.ts:30-55` |
| 我的主页 | 消费 `myNotesVersion`，只在版本变化且当前在「笔记」Tab 时重拉列表 | `pages/mine/index.vue:145`、`:151`、`:178-183` |
| 私信笔记卡片 | 消费 `feedChanges.deleted`，已删除的卡片不再展示 | `pages/message/components/ChatNoteCard.vue:23-24` |
| `services` 层 | 当前仓库没有独立 `services` 目录；运行时桥接由 `api/*`、`utils/*` 和少数组件内的平台 API 承担 | `src` 顶层目录（`api`、`stores`、`utils`、`composables` 等） |
| `Storage` | 笔记模块没有直接读写；间接通过请求层 token 和首页流缓存 | 见第 8 节 |
| API 模块 | 详情、删除、可见范围、互动、关注、分享信息、评论、私信 | `src/api/modules/note.ts`、`interaction.ts`、`follow.ts`、`comment.ts`、`message.ts` |

### 5.1 API 节点表

| API 模块 | 函数 | 笔记链路调用方 | 说明 |
| --- | --- | --- | --- |
| `src/api/modules/note.ts` | `getNoteDetail`（`:21-63`） | `index.vue:141` | 归一化 ID、保留 long 精度、校验详情结构 |
| `src/api/modules/note.ts` | `deleteNote`（`:65-67`） | `index.vue:257` | 删除笔记 |
| `src/api/modules/note.ts` | `updateNoteVisibility`（`:70-79`） | `index.vue:216` | 可见范围字符串枚举 → 后端整数码 |
| `src/api/modules/interaction.ts` | `likeNote` / `unlikeNote` / `collectNote` / `uncollectNote`（`:20-34`） | `index.vue:300`、`:315` | 幂等写接口，`showError: false` |
| `src/api/modules/interaction.ts` | `fetchNoteShareInfo`（`:42-48`） | `NoteShareSheet.vue:57` | 获取分享口令与海报地址 |
| `src/api/modules/follow.ts` | `followUser` / `unfollowUser`（`:47-54`） | `index.vue:192` | 关注与取关 |
| `src/api/modules/follow.ts` | `fetchSocialList`（`:66-85`） | `NoteShareSheet.vue:149` | 取关注列表作为分享好友候选 |
| `src/api/modules/message.ts` | `sendMessage`（`:169-176`） | `NoteShareSheet.vue:184` | HTTP 兜底发送笔记卡片 |
| `src/api/modules/message.ts` | `createClientMsgId`（`:214-217`） | `NoteShareSheet.vue:182` | 重试复用同一条消息标识 |
| `src/api/modules/comment.ts` | 评论列表、回复、创建、删除、点赞、取消点赞 | `commentSection.vue:3-10` | 评论区内部编排 |

## 6. 状态被谁持有（唯一 source of truth）

| 状态 | 唯一持有者 | 是否可下放 | 原因 |
| --- | --- | --- | --- |
| `note` 详情对象 | `index.vue:36` | 否 | 影响正文、互动栏、分享、关注、删除、可见范围 |
| `noteId` | `index.vue:37` | 否 | 路由参数，所有请求的主键 |
| `loading` / `loadError` | `index.vue:38-39` | 否 | 决定整页状态视图与重试动作 |
| `contentExpanded` / `contentOverflows` | `index.vue:40-41` | 否 | 测量依赖页面实例与页面生命周期 |
| `visibility` | 由 `note.visibility` 计算（`index.vue:48`） | 否 | 不希望再出现页面自建状态与后端不同步 |
| `visibilitySheet` / `visibilityPending` | `index.vue:44-45` | 否 | 提交中状态要挡住关闭与重复选择 |
| `shareVisible` | `index.vue:49` | 否 | 分享弹层由页面挂载和关闭 |
| `navbarMenuOpen` / `commentOverlayOpen` | `index.vue:50-51` | 否（镜像值） | 只用于汇总「是否有遮罩挡住视频」 |
| `confirmation` | `index.vue:53` | 否 | 删除与取关共用同一个确认弹窗 |
| `likePending` / `collectPending` / `followPending` / `deletePending` | `index.vue:61-64` | 否 | 请求互斥与 UI 禁用 |
| `pageVisible` | `index.vue:52` | 否 | 页面生命周期结果，视频和其他区块都需要 |
| `fullscreen` | `index.vue:54` | 否 | 影响页面滚动与返回键顺序 |
| 导航菜单 `visible` | `NoteNavbar.vue:26` | 是 | 只服务导航菜单本身；页面只镜像一份 |
| 分享面板所有临时态 | `NoteShareSheet.vue:18-33` | 是 | 卸载/关闭后可丢，不影响页面提交 |
| 视频播放状态 | `NoteDetailVideo.vue:11-15` | 是 | 依赖视频实例与播放事件 |
| 评论分页、排序、列表、错误、空态 | `commentSection.vue:39-58` | 是 | 只对评论区块有意义 |
| 评论输入、回复对象、删除确认 | `comment.vue:30-48` | 是 | 只服务评论输入与删除确认 |

## 7. 关键链路

### 7.1 详情加载与失败分流

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面持有 `noteId`、`loading`、`loadError`、`note` | `index.vue:36-39` |
| 方法被谁触发 | `onLoad` 校验 `id`；失败视图的按钮再次触发 | `index.vue:118-125`、`:423-433` |
| 数据传给谁 | `getNoteDetail` 返回归一化详情，页面写入 `note`，再通过 props 传给正文、互动栏、分享、视频 | `index.vue:141-142`、`:389-410`、`:435-443`、`:453-461` |
| 改完怎么回流 | 成功重渲染子组件；失败按 `NoteFailure` 映射标题与动作；已删除时写 store 并标记我的笔记 | `note-failure.ts:6-15`；`index.vue:77-85`、`:143-156`、`:162-167` |
| 账号切换保护 | 请求前记录 `accountKey`，返回后不一致则丢弃写回 | `index.vue:137`、`:142-144` |
| 已有详情时失败 | 只有 `error` / `network` 保留旧详情并 toast，其他错误清空详情进入失败视图 | `index.vue:147-152` |

### 7.2 点赞 / 收藏

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面 `note`、`likePending`、`collectPending`；store 持有跨页变更 | `index.vue:36`、`:61-62`；`stores/note.ts:26` |
| 方法被谁触发 | 互动栏 emit `like` / `collect`；分享弹层收藏项 emit `collect` | `NoteInteractionToolbar.vue:41`、`:56`；`NoteShareSheet.vue:39-46` |
| 数据传给谁 | 页面 `fetchLike` / `fetchCollect` 调互动接口；返回值只取 `{ liked, likeCount }` 或 `{ collected, collectCount }` | `index.vue:293-322` |
| 改完怎么回流 | `applyInteraction` 校验对象与账号后 `Object.assign`，并写 `recordFeedChange`；首页流 watcher 同步列表与缓存 | `index.vue:287-291`；`useHomeFeed.ts:30-55` |
| 并发保护 | 两个 pending 独立，互不等待；删除中时禁止点赞收藏 | `index.vue:60-64`、`:295`、`:311` |

### 7.3 评论计数

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 评论区持有列表与分页；页面只持有 `note.commentCount` 和 store 变更 | `commentSection.vue:39-58`；`index.vue:36` |
| 方法被谁触发 | 评论创建、评论删除、列表拉取成功分别 emit | `commentSection.vue:110`、`:217`、`:245` |
| 数据传给谁 | 页面 `onCommentCreated` / `onCommentsDeleted` / `onCommentCountSynced` 统一写入 | `index.vue:272-285` |
| 改完怎么回流 | 更新 `note.commentCount` 后写 `feedChanges.commentCount`；互动栏和分享面板通过 props 重新渲染 | `index.vue:281-285`；`NoteInteractionToolbar.vue:48`、`:62-64`、`:69` |
| 乐观更新的边界 | 创建评论先本地 +1，随后列表接口回来再校准；删除按本地数量先减，随后接口总数校准 | `index.vue:271-280`；`commentSection.vue:202-203`、`:110` |

### 7.4 可见范围

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面 `visibilitySheet` / `visibilityPending`；实际值从 `note.visibility` 派生 | `index.vue:44-48` |
| 方法被谁触发 | 导航菜单 emit `visibility` 打开弹层；弹层 emit `select` 提交 | `NoteNavbar.vue:94-106`；`index.vue:377`、`:445-452` |
| 数据传给谁 | 页面把字符串枚举交给 `updateNoteVisibility` 转成整数码 | `index.vue:209-217`；`api/modules/note.ts:70-79` |
| 改完怎么回流 | 用接口返回的 code 写回 `note.visibility`；计算属性更新 → 导航显示新文案；关闭弹层；`markMyNotesChanged` 让我的主页重拉 | `index.vue:219-224`；`pages/mine/index.vue:178-183` |
| 保存中交互 | 弹层选项与关闭按钮都受 `saving` 保护；页面关闭方法也检查 `visibilityPending` | `NoteVisibilitySheet.vue:36`、`:50-51`、`:60-68`；`index.vue:205-207` |

### 7.5 关注 / 取关

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面 `followPending` 和 `note.author.followed` | `index.vue:63`、`:193` |
| 方法被谁触发 | 导航按钮 emit `follow`；页面判断已关注则先弹确认 | `NoteNavbar.vue:63-71`；`index.vue:180-184` |
| 数据传给谁 | `changeFollow(true/false)` 调 `followUser` / `unfollowUser` | `index.vue:186-199` |
| 改完怎么回流 | 仍指向同一个详情对象且账号未变时才写 `current.author.followed`；导航通过 props 重渲染 | `index.vue:192-193`；`NoteNavbar.vue:14`、`:66-70` |
| 跨页同步 | 目前只改当前详情对象，没有写 store；其他页面是否需要在返回后同步关注态，待确认 | `index.vue:193`；`stores/note.ts` 无关注字段 |

### 7.6 删除笔记

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面 `confirmation`、`deletePending` | `index.vue:53`、`:64` |
| 方法被谁触发 | 导航「删除笔记」emit `remove`；页面打开确认弹窗 | `NoteNavbar.vue:108-112`；`index.vue:201-203`、`:379` |
| 数据传给谁 | `removeNote` 调 `deleteNote` | `index.vue:251-265`；`api/modules/note.ts:65-67` |
| 改完怎么回流 | 成功后暂停视频、写 store 删除标记、标记我的笔记、清空详情、设置已删除错误态、返回上一页 | `index.vue:241-249` |
| 重复删除兼容 | 接口返回已删除（分类为 `deleted`）时按成功处理 | `index.vue:259-261`；`note-failure.ts:12-13` |
| 返回键 | `navigateBack` 且错误态为已删除时允许直接返回；删除请求中拦截返回 | `index.vue:324-326` |

### 7.7 分享面板

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 分享面板内部持有好友、选择、发送、海报、复制、微信可用性等全部临时态 | `NoteShareSheet.vue:18-33` |
| 方法被谁触发 | 导航分享项 emit `share`；页面打开面板 | `NoteNavbar.vue:88-92`；`index.vue:380`、`:453-461` |
| 数据传给谁 | 面板接收 `visible`、`note`、`collectPending`；用 `note.noteId` 拉分享信息，用 `note.visibility` 决定能否分享 | `NoteShareSheet.vue:15`、`:21`、`:55-60`、`:144-163` |
| 改完怎么回流 | 收藏动作只 emit `collect` 回页面，复用页面 `fetchCollect`；关闭 emit `close` 回页面；好友发送成功后自动关闭 | `NoteShareSheet.vue:45`、`:199`、`:206-208`；`index.vue:459-460` |
| 分享范围 | 只有公开笔记（`visibility === 0`）可复制口令、生成海报、给好友发送；非公开显示「仅公开笔记可分享」 | `NoteShareSheet.vue:21`、`:274-275` |
| 好友分页 | 首次可见且可分享时拉关注列表，过滤非互关、已拉黑、重复项 | `NoteShareSheet.vue:51-53`、`:144-163` |
| 私信重试 | 每个收件人保留 `clientMsgId`，失败的收件人留在选中列表供重试，成功才删除 | `NoteShareSheet.vue:49`、`:180-200` |

### 7.8 视频暂停与恢复

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 页面 `videoSuspended` 汇总所有遮挡条件；视频组件持有播放位置和失败态 | `index.vue:66-75`；`NoteDetailVideo.vue:11-15` |
| 方法被谁触发 | 页面 `onHide`、导航菜单、评论输入/删除确认、可见范围弹层、分享弹层、确认弹窗、删除中都会影响 `videoSuspended` | `index.vue:66-75`、`:131`、`:378`、`:420`、`:445-470` |
| 数据传给谁 | `suspended` 作为 prop 传入视频组件 | `index.vue:395` |
| 改完怎么回流 | 视频组件监听 `suspended`，为真时暂停并把当前位置写回 `initialTime`；重新挂载时从该位置开始 | `NoteDetailVideo.vue:22-28`、`:54-68` |
| 命令式入口 | 页面在 `onHide` 和删除完成时直接调 `videoRef.pause()` | `index.vue:131`、`:243`；`NoteDetailVideo.vue:41` |
| 重新加载 | 视频地址为空或播放失败时，按钮 emit `reload`，页面重新拉详情；直接失败则组件内部重试 | `NoteDetailVideo.vue:34-39`、`:47-51`；`index.vue:396` |

### 7.9 返回键

| 优先级 | 行为 | 证据 |
| --- | --- | --- |
| 1 | 已删除错误态且来源是 `navigateBack` 时放行 | `index.vue:325` |
| 2 | 删除请求中拦截 | `index.vue:326` |
| 3 | 关闭页面级确认弹窗 | `index.vue:327-330` |
| 4 | 关闭分享弹层 | `index.vue:331-334` |
| 5 | 关闭导航菜单（子组件 `defineExpose.close`） | `index.vue:335`；`NoteNavbar.vue:30-34`、`:48` |
| 6 | 关闭可见范围弹层 | `index.vue:336-339` |
| 7 | 关闭评论删除确认 / 键盘 | `index.vue:340-341`；`commentSection.vue:274-280` |
| 8 | 退出图片全屏 | `index.vue:342-344`；`NoteImageGallery.vue:43` |

### 7.10 评论删除后的窗口校准

| 环节 | 结论 | 证据 |
| --- | --- | --- |
| 状态被谁持有 | 评论区持有 `lastLoadedCommentPage` 与每个根评论的回复页码 | `commentSection.vue:51-58` |
| 方法被谁触发 | `removeComment` 删除成功后调用刷新 | `commentSection.vue:194-227` |
| 数据传给谁 | `fetchComment(1, true, lastLoadedPage)` 把「用户已读到的页码」传给刷新逻辑 | `commentSection.vue:204`、`:226` |
| 改完怎么回流 | 逐页拉取到已读页码，合并记录，保留已展开的回复，再一次性替换列表 | `commentSection.vue:76-100` |
| 失败处理 | 刷新失败只 toast「已删除，评论列表刷新失败」，不把失败伪装成空列表 | `commentSection.vue:111-116`、`:42` |

## 8. Storage 总表

笔记模块本身**没有直接调用** `uni.setStorageSync` / `getStorageSync` / `removeStorageSync`。与笔记链路相关的只有两层间接存储：

| key | 写入者 | 读取者 | 触发时机 | 业务语义 |
| --- | --- | --- | --- | --- |
| `ys:token` | 请求层刷新 token（`src/api/request.ts:136-137`）、登录流程 | 请求层（`request.ts:166`） | 登录成功、刷新 token | 运行时登录态，不是笔记业务状态 |
| `ys:refresh-token` | 请求层（`request.ts:136-137`） | 请求层（`request.ts:125`） | 登录成功、刷新 token | 运行时登录态 |
| `ys:user` | 登录/用户 store | 用户 store / 请求层 | 登录成功、登出 | 运行时用户快照 |
| `ys:home-feed-cache[:cacheKey]` | 首页流缓存（`pages/index/feed/utils/cache.ts:20-52`） | 首页流 `useHomeFeed` | 首屏缓存、详情页变更回流时更新 | 失败补偿 / 首屏恢复缓存；不是笔记详情的 source of truth |

需要区分：

- **业务状态**：`note`、`feedChanges`、`myNotesVersion`。其中 `feedChanges` 和 `myNotesVersion` 只在内存中（`stores/note.ts:23-26`），不落 Storage。
- **运行时状态**：token、refresh token、用户快照、首页缓存。
- **失败补偿状态**：首页流缓存用于首屏恢复；详情页的 `loadError` 只在内存中，不落盘。
- 切换账号时 `noteStore` 会同步清空 `feedChanges`（`stores/note.ts:28`），避免上一个账号的点赞/删除标记污染下一个账号。

## 9. Schema / 配置表

本模块没有 JSON Schema、`jsonSchema`、`formSchema`、`columns` 之类的配置式 UI。现有「配置」都是组件内的渲染常量或枚举映射，只负责文案、图标、选项和禁用条件，不承担数据校验。

| 配置名 | 约束对象 | 字段定义 | 必填项 | 校验规则 | UI 扩展字段 | 触发链路 | 证据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `failureView` | `NoteFailure` → 失败页文案 | `network/auth/deleted/forbidden/unavailable/invalid/error` 七个 key，每个含 `title`、`actionText` | 全部 key | 无运行时校验，由 `classifyNoteFailure` 保证值域 | title / actionText | 详情请求失败 → 错误视图 → 按钮动作 | `index.vue:77-85`；`note-failure.ts:4-16` |
| `visibilityByCode` | 后端整数码 → 前端字符串枚举 | 0 公开 / 1 仅自己 / 2 互关 | 三个映射 | `Record<NoteDetail['visibility'], NoteVisibility>` 类型约束 | 无 | `note.visibility` → `visibility` 计算属性 → 导航文案 | `index.vue:46` |
| `visibilityLabels` | `NoteVisibility` → 中文标签 | public / private / mutual | 三个键 | `Record<NoteVisibility, string>` 类型约束 | label | 导航菜单显示当前可见范围 | `index.vue:47`、`:372` |
| `sheetText.options` | 可见范围弹层选项 | value / title / text / icon | 三项 | 无运行时校验 | icon / 说明文案 | 弹层渲染；点击 emit `select` | `NoteVisibilitySheet.vue:15-24` |
| `channels` | 分享弹层「分享到」渠道 | id / icon / label / tone / disabled / action | 五项 | 无运行时校验；禁用条件由 `busy`、`canShare`、`collectPending` 计算 | icon / tone / disabled / action | 渠道点击执行复制口令、海报、收藏 | `NoteShareSheet.vue:34-47` |
| `sortOptions` | 评论排序 | value / label | hot / new | 无运行时校验 | label | 切换排序 → 清空列表 → 重新拉第一页 | `commentSection.vue:34-37`、`:260-272` |
| `toolbarText` | 互动栏文案 | placeholder / like / unlike / collect / uncollect / comment | 六个键 | `as const` 类型约束 | 文案 | 按钮 label 与 aria-label | `NoteInteractionToolbar.vue:21-28` |
| `contentText` | 正文展开/收起文案 | expand / collapse | 两个键 | `as const` 类型约束 | 文案 | 正文展开按钮 | `NoteDetailContent.vue:15-18` |

补充结论：

- 真正做数据校验的地方在 API 层：`getNoteDetail` 内部调用 `validateNoteDetailResponse`（`api/modules/note.ts:29`），并把 `images`、`topics`、计数、布尔字段归一化（`:39-62`）。
- 失败分类是「错误码 → 用户可理解的失败类型」的纯映射，不是 Schema；它把 400、401、403、410、404 和网络错误分开（`note-failure.ts:6-15`）。
- 导航菜单的分享/可见范围/删除项是模板硬编码（`NoteNavbar.vue:88-113`），不是配置数组；因此没有「配置驱动显隐」的校验链路，显隐由 `author.self` 和 `visibilityLabel` 直接控制。

## 10. 通信方式选择与理由

| 场景 | 选择 | 理由 | 证据 |
| --- | --- | --- | --- |
| 传入展示数据 | `props` | 父组件持有 source of truth，子组件只读；比 store 更局部、更可追踪 | `index.vue:404-410`、`:435-443`、`:445-461` |
| 用户动作 | `emit` | 子组件表达意图（`toggle-content`、`like`、`collect`、`comment`、`select`），页面决定是否提交 | `NoteDetailContent.vue:11-13`；`NoteInteractionToolbar.vue:10-14`；`NoteVisibilitySheet.vue:10-13` |
| 父组件命令子组件 | 窄范围 `ref + defineExpose` | 只在确实需要命令式控制时使用：关闭菜单、打开评论输入、退出全屏、暂停视频 | `NoteNavbar.vue:48`；`commentSection.vue:286`；`NoteImageGallery.vue:43`；`NoteDetailVideo.vue:41` |
| 评论列表双向同步 | `v-model:comments` + `update:comments` | 评论子组件需要就地修改列表（删除、点赞回写），用 `v-model` 语义最直接；列表仍只在评论区内部，不升级为页面状态 | `commentSection.vue:310`；`comment.vue:25`、`:84-140` |
| 导航中间/右侧内容 | `slot`（`AppNavbar` 的 `#center` / `#right`） | 页面决定导航栏里放作者信息还是关注按钮/更多菜单，`NoteNavbar` 只组织骨架 | `NoteNavbar.vue:54-118` |
| 跨页面共享状态 | `store` | 只有真的跨页面（首页流、我的主页、私信卡片）才用；笔记页内部状态不进 store | `stores/note.ts:22-49`；`useHomeFeed.ts:51-55`；`pages/mine/index.vue:178-183`；`ChatNoteCard.vue:23` |
| 局部共享配置 | 无 `provide/inject` | 当前层级最多三层，props/emit 足够；没有把 `provide/inject` 当全局状态通道 | `src/pages/note` 内无 `provide` / `inject` |
| 主题 | `useAppearanceStore` | 主题唯一来源；页面根节点绑定 `themeClass` | `index.vue:368`；`NoteNavbar.vue:24`、`:27` |

## 11. 优势说明

### 11.1 封装性

- 页面不再知道正文和互动栏的 DOM 结构与样式，只传数据和接动作；后续改正文折叠样式、改互动栏图标时不需要动页面容器。
- 评论分页、排序、错误、空态全部收在评论区，页面只拿计数事件，避免页面同时维护两套分页游标。
- 视频播放位置、失败重试、暂停命令收在视频组件，页面只决定「是否应该暂停」。

### 11.2 代码简洁度

- 页面删除了大段正文、工具栏模板与样式（`index.vue:474-495` 只剩页面壳样式），职责集中在加载、写接口、弹层和返回键。
- 计数格式函数从页面移到互动栏（`NoteInteractionToolbar.vue:16-19`），正文测量仍留在页面（因为依赖页面实例），避免为了「看起来纯」把平台依赖伪装成工具函数。
- 评论删除后的分页校准集中在一个 `fetchComment` 参数链上（`commentSection.vue:60-120`、`:194-227`），不再由页面拼接刷新逻辑。

### 11.3 语义明确性

- 事件名直接表达业务意图：`toggle-content`、`like`、`collect`、`select`、`comment-created`、`comments-deleted`、`comment-count-synced`、`overlay-change`。
- 跨页同步只有两个语义明确的方法：`recordFeedChange`（某篇笔记的某个字段变了）和 `markMyNotesChanged`（我的笔记列表需要重拉），没有把整份详情塞进 store。
- 失败态使用 `NoteFailure` 联合类型和 `failureView` 映射，页面不需要在多处写 `if (code === ...)`。

## 12. 边界风险与待确认项

### 12.1 已确认的边界偏移

1. **正文测量跨组件依赖 DOM 类名。**
   页面 `measureContent` 查询 `.note-content__body--collapsed` 和 `.note-content__measure`（`index.vue:98-99`），这两个节点现在由 `NoteDetailContent` 渲染（`NoteDetailContent.vue:30-37`）。组件内部改类名或调整结构时，`contentOverflows` 会静默变成 `false`，正文不再显示「展开全文」。
   - 影响：封装性被破坏，页面与子组件存在隐式 DOM 契约。
   - 建议方向（仅分析，不落代码）：由 `NoteDetailContent` 自己测量并通过 `defineExpose` 提供测量结果，或由子组件 emit `content-overflow-change`；页面保留 `contentExpanded` 即可。

2. **`NoteShareSheet` 直接承担接口与平台副作用。**
   它直接 import 并调用 `fetchSocialList`、`fetchNoteShareInfo`、`sendMessage`（`NoteShareSheet.vue:3-5`），并在内部调用剪贴板、下载、保存相册、微信分享（`:62-142`）。按 skill 的 `common` 组件边界，接口请求、跨域编排不应藏在业务区块内部。
   - 可以接受的理由：分享面板是一个完整、自包含的用户流程，且组件只在详情页使用。
   - 需要确认：是否后续会被其他入口复用；若会，建议把「好友加载 / 私信发送」上提到页面或独立 composable，弹层只保留展示与局部选择。

3. **页面级返回键绕过了弹层的保存/发送锁。**
   `onBackPress` 直接关闭分享弹层和可见范围弹层（`index.vue:331-339`），而弹层自身只在遮罩点击和关闭按钮上做了 `sending` / `saving` 保护（`NoteShareSheet.vue:223`、`:206-208`；`NoteVisibilitySheet.vue:36`、`:60-68`）。硬件返回键可以在保存/发送过程中关闭面板，但请求仍会继续。
   - 待确认：这是否是预期行为；如果不是，返回键应调用与按钮相同的受保护关闭方法。

### 12.2 待确认项

| 事项 | 现象 | 证据 | 需要确认的问题 |
| --- | --- | --- | --- |
| 分享好友列表不会在再次打开时刷新 | 首次加载后 `nextFriendsPage` 变成 2，之后 `visible` 再次为真时 watcher 不会重新加载 | `NoteShareSheet.vue:51-53`、`:156-157` | 是否希望每次打开都刷新好友列表，还是保留本次页面生命周期内的缓存 |
| 失败分类删除了旧类型 | HEAD 版本还有 `offline`、`auditing`、`private`、`blocked`；当前只剩 `network/auth/deleted/forbidden/unavailable/invalid/error` | `note-failure.ts:4-16`（对比 `git diff HEAD` 删除段） | 后端是否仍会返回「下线 / 审核中 / 私密 / 被拉黑」这些业务码；如果仍会，现在会落到 `error` 的通用文案 |
| 关注态没有跨页同步 | 关注/取关只修改当前 `note.author.followed`，没有写 store | `index.vue:193`；`stores/note.ts` 无关注字段 | 从详情页返回用户主页/信息流后，是否需要同步关注按钮状态 |
| 可见范围变化没有写 `feedChanges` | 只调用 `markMyNotesChanged`，没有写信息流变更 | `index.vue:219`；`stores/note.ts:31-33` | 如果发现流/他人主页缓存了该笔记，是否需要在可见范围变化后移除或刷新 |
| 视频暂停有两套入口 | `onHide` 直接 `videoRef.pause()`，同时 `pageVisible=false` 会触发 `suspended` 的 watch 再暂停一次 | `index.vue:130-133`、`:66-75`；`NoteDetailVideo.vue:22-28` | 是否为刻意双保险；若不是，可只保留一套，避免重复调用平台视频上下文 |
| 分享范围判断有两处 | 页面用 `visibilityByCode` 映射，分享弹层直接用 `note.visibility === 0` | `index.vue:46`；`NoteShareSheet.vue:21` | 可见范围枚举扩展时是否容易漏改；是否需要共享一个常量/工具 |

## 13. 适合画 Canvas 的节点清单

### 13.1 页面与组件节点

| 节点 ID | 标签 | 分组 | 类型 |
| --- | --- | --- | --- |
| `PAGE_NOTE` | 笔记详情页 `index.vue` | 页面容器 | 容器 |
| `NAVBAR` | `NoteNavbar` | 顶部区块 | 业务区块 |
| `CONTENT` | `NoteDetailContent` | 内容区块 | 展示 |
| `TOOLBAR` | `NoteInteractionToolbar` | 底部区块 | 展示 |
| `VISIBILITY_SHEET` | `NoteVisibilitySheet` | 弹层 | 业务区块 |
| `SHARE_SHEET` | `NoteShareSheet` | 弹层 | 业务区块（边界例外） |
| `VIDEO` | `NoteDetailVideo` | 媒体区 | 业务区块 |
| `GALLERY` | `NoteImageGallery` | 媒体区 | 业务区块 |
| `COMMENT_SECTION` | `CommentSection` | 评论子树 | 业务区块 / 局部容器 |
| `COMMENT` | `Comment` | 评论子树 | 业务区块 |
| `APP_NAVBAR` | `AppNavbar` | 公共组件 | 展示 |
| `APP_AVATAR` | `AppAvatar` | 公共组件 | 展示 |
| `APP_IMAGE` | `AppImage` | 公共组件 | 展示 |
| `APP_CONFIRM` | `AppConfirm` | 公共组件 | 展示 / 交互 |
| `APP_ASYNC` | `AppAsyncState` | 公共组件 | 展示 |
| `EMPTY_STATE` | `EmptyState` | 公共组件 | 展示 |

### 13.2 数据与外部节点

| 节点 ID | 标签 | 分组 |
| --- | --- | --- |
| `STORE_NOTE` | `useNoteStore` | 跨页数据层 |
| `STORE_USER` | `useUserStore`（accountKey） | 跨页数据层 |
| `STORE_APPEARANCE` | `useAppearanceStore` | 主题 |
| `API_NOTE` | `api/modules/note` | API |
| `API_INTERACTION` | `api/modules/interaction` | API |
| `API_FOLLOW` | `api/modules/follow` | API |
| `API_MESSAGE` | `api/modules/message` | API |
| `API_COMMENT` | `api/modules/comment` | API |
| `API_REQUEST` | `api/request`（token / ApiError） | API 基础层 |
| `UTIL_FAILURE` | `note-failure.ts` | 工具 |
| `UTIL_MEDIA` | `noteMediaUrl.ts` | 工具 |
| `UTIL_FORMAT` | `utils/format` | 工具 |
| `UTIL_TOAST` | `utils/toast` | 工具 |
| `UTIL_NAV` | `utils/navigation` | 工具 |
| `UTIL_NOTE_CARD` | `utils/note-card` | 工具 |
| `PLATFORM` | `uni` 平台 API（剪贴板 / 下载 / 分享 / 视频 / 键盘） | 平台 |
| `ROUTER` | 页面跳转（登录 / 首页 / 用户主页） | 平台 |
| `STORAGE` | `uni Storage` | 持久化 |
| `CONSUMER_FEED` | 首页信息流 `useHomeFeed` | 跨页消费方 |
| `CONSUMER_MINE` | 我的主页 `pages/mine/index.vue` | 跨页消费方 |
| `CONSUMER_CHAT` | 私信笔记卡片 `ChatNoteCard` | 跨页消费方 |

## 14. 适合画 Canvas 的边清单

### 14.1 父子通信边

| 起点 | 终点 | 类型 | 标签 |
| --- | --- | --- | --- |
| `PAGE_NOTE` | `NAVBAR` | props | `author` / `visibilityLabel` / `followPending` |
| `NAVBAR` | `PAGE_NOTE` | emit | `back` / `author` / `follow` / `share` / `visibility` / `remove` / `menu-change` |
| `PAGE_NOTE` | `CONTENT` | props | `note` / `noteMeta` / `contentExpanded` / `contentOverflows` |
| `CONTENT` | `PAGE_NOTE` | emit | `toggle-content` |
| `PAGE_NOTE` | `TOOLBAR` | props | `note` / `likePending` / `collectPending` |
| `TOOLBAR` | `PAGE_NOTE` | emit | `comment` / `like` / `collect` |
| `PAGE_NOTE` | `VISIBILITY_SHEET` | props | `visible` / `visibility` / `saving` |
| `VISIBILITY_SHEET` | `PAGE_NOTE` | emit | `select` / `close` |
| `PAGE_NOTE` | `SHARE_SHEET` | props | `visible` / `note` / `collectPending` |
| `SHARE_SHEET` | `PAGE_NOTE` | emit | `close` / `collect` |
| `PAGE_NOTE` | `VIDEO` | props | `src` / `cover` / `suspended` |
| `VIDEO` | `PAGE_NOTE` | emit | `reload` |
| `PAGE_NOTE` | `VIDEO` | ref | `pause()` |
| `PAGE_NOTE` | `GALLERY` | props | `images` |
| `GALLERY` | `PAGE_NOTE` | emit | `fullscreen` |
| `PAGE_NOTE` | `GALLERY` | ref | `exitFullscreen()` |
| `PAGE_NOTE` | `COMMENT_SECTION` | props | `articleId` |
| `COMMENT_SECTION` | `PAGE_NOTE` | emit | `comment-created` / `comments-deleted` / `comment-count-synced` / `overlay-change` |
| `PAGE_NOTE` | `COMMENT_SECTION` | ref | `openComposer()` / `loadMore()` / `closeKeyboard()` / `closeDeleteConfirm()` |
| `COMMENT_SECTION` | `COMMENT` | props / v-model | `comments` / `loading` |
| `COMMENT` | `COMMENT_SECTION` | emit | `update:comments` / `delete` / `like` / `load-more-replies` / `submit` / `overlay-change` |
| `COMMENT_SECTION` | `COMMENT` | ref | `likeComplete()` / `deleteComplete()` / `closeKeyboard()` / `closeDeleteConfirm()` |
| `PAGE_NOTE` | `APP_CONFIRM` | props | `visible` / `title` / `content` / `confirmText` / `danger` |
| `APP_CONFIRM` | `PAGE_NOTE` | emit | `confirm` / `cancel` |
| `PAGE_NOTE` | `APP_ASYNC` | props | `icon` / `title` / `description` / `actionText` |
| `APP_ASYNC` | `PAGE_NOTE` | emit | `action` |
| `NAVBAR` | `APP_NAVBAR` | slot | `#center` / `#right` |

### 14.2 数据与外部边

| 起点 | 终点 | 类型 | 标签 |
| --- | --- | --- | --- |
| `PAGE_NOTE` | `API_NOTE` | API | `getNoteDetail` / `deleteNote` / `updateNoteVisibility` |
| `PAGE_NOTE` | `API_INTERACTION` | API | `like` / `unlike` / `collect` / `uncollect` |
| `PAGE_NOTE` | `API_FOLLOW` | API | `followUser` / `unfollowUser` |
| `SHARE_SHEET` | `API_INTERACTION` | API | `fetchNoteShareInfo` |
| `SHARE_SHEET` | `API_FOLLOW` | API | `fetchSocialList` |
| `SHARE_SHEET` | `API_MESSAGE` | API | `sendMessage` / `createClientMsgId` |
| `COMMENT_SECTION` | `API_COMMENT` | API | 评论列表 / 回复 / 创建 / 删除 / 点赞 |
| `PAGE_NOTE` | `UTIL_FAILURE` | 函数 | `classifyNoteFailure` |
| `PAGE_NOTE` | `UTIL_FORMAT` | 函数 | `formatNoteTime` |
| `VIDEO` / `SHARE_SHEET` | `UTIL_MEDIA` | 函数 | `noteMediaUrl` |
| `PAGE_NOTE` | `UTIL_NAV` | 函数 | `goBack` |
| `PAGE_NOTE` / `SHARE_SHEET` / `COMMENT` / `COMMENT_SECTION` | `UTIL_TOAST` | 函数 | `toast` |
| `SHARE_SHEET` | `UTIL_NOTE_CARD` | 函数 | `encodeNoteCard` |
| `PAGE_NOTE` / `NAVBAR` | `STORE_APPEARANCE` | store | `themeClass` / `iconSuffix` |
| `PAGE_NOTE` | `STORE_USER` | store（经 note store） | `accountKey` |
| `PAGE_NOTE` | `STORE_NOTE` | store 写 | `recordFeedChange` / `markMyNotesChanged` |
| `STORE_NOTE` | `CONSUMER_FEED` | store 读 | `feedChanges` |
| `STORE_NOTE` | `CONSUMER_MINE` | store 读 | `myNotesVersion` |
| `STORE_NOTE` | `CONSUMER_CHAT` | store 读 | `feedChanges.deleted` |
| `PAGE_NOTE` | `ROUTER` | 平台 | 登录 / 首页 / 用户主页 |
| `VIDEO` | `PLATFORM` | 平台 | `createVideoContext` |
| `COMMENT` | `PLATFORM` | 平台 | 键盘高度 / `hideKeyboard` |
| `SHARE_SHEET` | `PLATFORM` | 平台 | 剪贴板 / 下载 / 保存相册 / `uni.share` |
| `API_REQUEST` | `STORAGE` | 持久化 | `ys:token` / `ys:refresh-token` / `ys:user` |

## 15. 推荐分组方式

建议 Canvas 按「层」而不是按文件树分组：

1. **页面容器层**：`PAGE_NOTE`，只放详情页本身，突出它是 source of truth。
2. **静态展示区块**：`NAVBAR`、`CONTENT`、`TOOLBAR`，围绕页面排成上下结构。
3. **媒体区**：`VIDEO`、`GALLERY`，与 `CONTENT` 并列，强调 `type === 2` 的分支。
4. **弹层与确认**：`SHARE_SHEET`、`VISIBILITY_SHEET`、`APP_CONFIRM`，画在页面右侧或下方，边标注「打开 / 关闭」。
5. **评论子树**：`COMMENT_SECTION` → `COMMENT`，单独一列，突出分页与 `v-model`。
6. **跨页数据层**：`STORE_NOTE` 放中央偏下，向上连页面、向下连三个消费方。
7. **API / 工具 / 平台**：放在最底层，按 `note / interaction / follow / message / comment` 分列，避免与组件层混在一起。
8. **主题与生命周期**：`APP` / `STORE_APPEARANCE` 放左上角，用虚线连到页面根节点。

## 16. 最终结论

1. **职责边界整体成立。** `index.vue` 现在只做页面级决策：请求、提交、弹层、路由、返回键、跨页 store 回流（`index.vue:135-345`）；正文、互动栏、视频、分享、可见范围、评论各自收口。
2. **状态归属比 HEAD 更清晰。** 可见范围从页面自建状态改为详情派生（`index.vue:46-48`），避免「本地选了但没提交」的假状态；评论分页、视频位置、分享临时态都留在各自区块。
3. **通信方式与语义匹配。** 展示值走 `props`，用户动作走 `emit`，命令式控制只保留窄 `defineExpose`，跨页共享只走 `noteStore`，没有滥用 `provide/inject`。
4. **有两处需要后续关注。** 一是正文测量仍依赖子组件 DOM 类名（`index.vue:98-99` ↔ `NoteDetailContent.vue:30-37`）；二是 `NoteShareSheet` 把接口请求和平台副作用放进了业务区块（`NoteShareSheet.vue:3-5`、`:62-204`）。这两处不影响当前功能，但会影响后续复用和封装稳定性。

## 17. 自检表

| 结论 | 证据位置 | 状态 |
| --- | --- | --- |
| 页面是唯一详情状态持有者 | `index.vue:34-75`、`:135-160`、`:241-265` | 已确认 |
| 正文与互动栏已拆成展示组件 | `index.vue:404-410`、`:435-443`；`NoteDetailContent.vue:21-66`；`NoteInteractionToolbar.vue:31-70` | 已确认 |
| 正文测量跨组件依赖 DOM 类名 | `index.vue:93-107`；`NoteDetailContent.vue:30-37` | 已确认 |
| 可见范围由详情派生并调接口提交 | `index.vue:46-48`、`:209-232`；`api/modules/note.ts:70-79` | 已确认 |
| 分享面板自包含且直接调 API | `NoteShareSheet.vue:3-5`、`:55-60`、`:144-163`、`:173-204` | 已确认 |
| 评论分页与列表归评论区 | `commentSection.vue:39-58`、`:60-286` | 已确认 |
| 评论子组件通过 `v-model:comments` 回写列表 | `commentSection.vue:310`；`comment.vue:25`、`:84-140` | 已确认 |
| 跨页回流通过 `useNoteStore` | `stores/note.ts:22-49`；`index.vue:284`、`:290`；`useHomeFeed.ts:51-55`；`pages/mine/index.vue:178-183`；`ChatNoteCard.vue:23` | 已确认 |
| 视频暂停由页面计算、组件执行 | `index.vue:66-75`、`:131`、`:243`；`NoteDetailVideo.vue:17-28`、`:41` | 已确认 |
| 失败分类是纯工具且值域已收缩 | `note-failure.ts:4-16`；`index.vue:77-85` | 已确认；旧类型是否仍出现待确认 |
| 返回键按弹层/评论/全屏顺序处理 | `index.vue:324-345`；`NoteNavbar.vue:30-34`、`:48`；`commentSection.vue:274-286`；`NoteImageGallery.vue:43` | 已确认 |
| 笔记模块没有直接 Storage 读写 | `src/pages/note` 无 `setStorageSync` / `getStorageSync`；间接存储见 `constants/index.ts:44-49`、`api/request.ts:102-104`、`pages/index/feed/utils/cache.ts:20-52` | 已确认 |
| 没有 JSON Schema，只有渲染配置常量 | `index.vue:77-85`；`NoteVisibilitySheet.vue:15-24`；`NoteShareSheet.vue:34-47`；`commentSection.vue:34-37` | 已确认 |
| 关注态未跨页同步 | `index.vue:193`；`stores/note.ts` 无关注字段 | 待确认是否需要 |
| 分享好友列表再次打开不刷新 | `NoteShareSheet.vue:51-53`、`:156-157` | 待确认是否为预期 |
