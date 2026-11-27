# 笔记详情工程总结

更新于 2026-11-27。键盘布局的真机验证于 2026-11-19 完成，适用于当时的 HBuilderX 安卓基座和 WebView 环境。

## 页面、面板和键盘

详情页使用纵向 Flex，正文和评论在 `scroll-view` 内滚动，原底栏独占页面底部一行。评论弹窗打开时，遮罩覆盖背景，底栏仍在原位。弹窗的白色面板从输入栏延伸到屏幕底边，系统键盘盖在面板下半段。

`t-popup` 的 `placement="bottom"` 将面板锚定在底部。键盘弹起后，在**面板外层**增加 `keyH` 高的 `padding-bottom`，输入框和发送按钮随面板内部布局移到键盘上边缘。内边距和内容一起绘制面板背景，因此键盘下方仍是白色区域。此前的 `bottom: keyH` 会抬起整块面板，面板下方会露出遮罩。键盘收起时，面板底部恢复使用 `safe-area-inset-bottom`，给系统手势区留空间。

## 为什么要同时配置系统和 WebView

| 层级 | 配置 | 实际作用 |
| --- | --- | --- |
| 安卓页面窗口 | `softinputMode: "nothing"` | 系统键盘覆盖原窗口，页面高度保持稳定。 |
| uni-app 输入框 | `:adjust-position="false"` | 关闭输入框的自动上推。 |
| WebView 视图层 | `navigator.virtualKeyboard.overlaysContent = true` | 开启键盘覆盖模式，使输入框聚焦时的可视区域保持原位。 |
| 评论面板 | `uni.onKeyboardHeightChange` → `keyH` → `custom-style` | 使用键盘高度更新输入面板的底部内边距。 |

排查双重位移时，真机的布局窗口高度一直是 `776px`。当时面板已经设置 `bottom: 286px`，WebView 的 `visualViewport.offsetTop` 又变为 `270px`，画面整体上移，背景底栏也出现在键盘上方。启用 `overlaysContent` 后，额外平移归零。这些数值仅用于说明实测现象，布局按键盘高度回调动态计算。

[HTML5+ WebView 键盘模式](https://www.html5plus.org/doc/zh_cn/webview.html#WebviewStyles) · [uni-app input](https://uniapp.dcloud.net.cn/component/input.html) · [Chrome VirtualKeyboard API](https://developer.chrome.com/docs/web-platform/virtual-keyboard)

## 实现位置与数据流

| 文件 | 职责 |
| --- | --- |
| [pages.json](../../../src/pages.json) | 给 `pages/note/index` 配置 `app-plus.softinputMode: "nothing"`。 |
| [详情页 index.vue](../../../src/pages/note/index.vue) | `keyboardViewport` 的 `renderjs` 在 WebView 视图层探测并启用覆盖模式。挂载时启用，根节点 `touchstart` 在输入入口聚焦前也会执行。页面继续通过 `onResize(measureContent)` 重新测量正文折叠。 |
| [commentSection.vue](../../../src/pages/note/media/components/commentSection.vue) | 转发详情页对 `openComposer()` 和 `closeKeyboard()` 的调用。 |
| [comment.vue](../../../src/pages/note/media/components/comment.vue) | 管理弹窗开关和 `keyH`，在组件挂载时注册键盘高度回调，卸载时用同一回调解绑。输入框聚焦后，键盘高度更新通过 `custom-style` 应用到 `t-popup` 面板。 |

面板样式的核心实现如下。

```ts
const composerStyle = computed(() => ({
  'padding-bottom': keyH.value > 0
    ? `${keyH.value}px`
    : 'env(safe-area-inset-bottom, 0px)'
}))
```

`keyH` 使用键盘回调的像素值。`t-popup` 保持 `placement="bottom"` 并绑定 `:custom-style="composerStyle"`，输入框自身的间距继续由 `.note-comment-composer` 提供。正文滚动区沿用原有 Flex 分配，键盘避让发生在弹窗面板这一层。

Vue 3 页面逻辑用 `<script setup lang="ts">`。详情页使用 `<renderjs name="keyboardViewport">` 单独声明视图层模块，避免 `vue-tsc` 将它当成第二段 Vue 业务脚本。当前 App 编译器会把该模块编入 `app-renderjs.js`，并在页面挂载时执行 `mounted`。`navigator.virtualKeyboard` 的类型声明位于 [env.d.ts](../../../src/env.d.ts)。[uni-app renderjs](https://uniapp.dcloud.net.cn/tutorial/renderjs.html) · [键盘高度监听](https://uniapp.dcloud.net.cn/api/key.html#onkeyboardheightchange)

## 真机复测要点

- 在安卓基座打开评论输入框，核对详情内容和原底栏位置，确认键盘弹起时没有整体上推。
- 检查键盘完全弹出后的画面。输入栏和发送按钮在键盘顶边上方，面板背景向下延伸，边缘没有露出灰色遮罩。
- 收起键盘，确认面板回到底部并恢复安全区留白。关闭弹窗后，确认正文滚动位置和原底栏仍在原位。
- 换 WebView 内核、输入法或平台时重新验证。视图层通过能力探测使用 `navigator.virtualKeyboard`，当前键盘高度监听按 `APP-PLUS` 编译。当前真机结果适用于上述安卓环境。

## 评论区的分页、删除和滚动位置

[commentSection.vue](../../../src/pages/note/media/components/commentSection.vue) 持有 `cmData`、排序、页码与请求状态。它通过 `v-model:comments="cmData"` 把列表传给 [comment.vue](../../../src/pages/note/media/components/comment.vue)。子组件负责渲染、回复输入和 `AppConfirm` 删除确认。`deleteComplete()` 和 `likeComplete()` 通过 `update:comments` 回传更新后的列表。楼中楼可以点赞、回复，已有回复正文中的 `@昵称` 可以打开对应主页。点赞时先保存 `liked` 和 `likeCount` 的快照，再立刻更新显示。请求成功用响应校准，失败恢复快照。

| 触发时机 | 列表如何更新 |
| --- | --- |
| 首次打开或切换排序 | 请求第一页并替换列表，重新记录分页和回复展开状态。 |
| 加载更多 | `loadMore()` 调用 `fetchComment(nextCommentPage, false)`，按 `commentId` 去重后追加。删除后页码可能退到 1，因此操作类型由 `replace` 明确，页码 1 同样可以用于补拉。 |
| 删除接口成功 | `deleteComplete()` 先从界面删掉对应评论。删一级评论时按 `1 + replyCount` 更新本地总数，删单条回复时减 1。 |
| 删除后重新校准 | 记录 `lastLoadedCommentPage`，从第 1 页重拉到此前已加载的最后一页或服务端末页。全部返回后一次提交列表，按 ID 去重，合并仍在列表中的楼层已展开回复。用后端 `commentCount` 校准总数，并同步详情底栏和首页卡片。 |
| 删除成功但校准请求失败 | 保留本地删除结果并提示刷新失败。受影响的分页向前退一页，下次加载用 ID 去重处理重叠。 |

早期实现只重拉第一页。H5 模拟从第二页底部删除，刷新后 `scrollTop` 从 `1326px` 降到 `422px`。原因是第二页记录被替换掉后，滚动容器的新最大偏移量只有 `422px`。

`v-for` 的 `:key="comment.commentId"` 让 Vue 在替换列表时复用仍存在的评论节点，接口返回新对象也能复用。滚动偏移受容器高度和列表顺序影响。重拉已加载的页能减少因页面被裁掉产生的跳动。排序变化、评论高度变化、上方记录被移除时，阅读位置还是可能移动。若后续要求精确保住阅读位置，可以在更新前记录首个可见评论 ID 和它距容器顶部的距离，渲染后再校正偏移。当前列表校准依靠的是保留已加载页和展开内容。

`node scripts/check-note.mjs` 涵盖删除后立即移除、后台重拉期间保留第二页、校准后仍保有正确的分页内容，以及点赞失败回滚。

## 「谁可以看」面板与菜单样式

- [NoteVisibilitySheet.vue](../../../src/pages/note/common/NoteVisibilitySheet.vue) 改用 `<t-popup placement="bottom">` 承载遮罩、安全区和退场。面板内容沿用项目样式令牌。保存期间忽略重复点选和遮罩关闭，成功后关闭面板并回显新状态，失败时保留原选项。
- [NoteNavbar.vue](../../../src/pages/note/common/NoteNavbar.vue) 按设计稿 6.1a 恢复单行信息层级。左侧图标 `18px`、标题 `14px`、右侧状态 `11px` 常规字重、箭头 `13px`，行高 `44px`。状态靠右，标题和状态保持单行。作者菜单以 `190px` 为最小宽度，按内容展开，访客菜单为 `148px`。在 375px 宽的 H5 上，「仅自己可看」只把菜单撑到 `198px`。尺寸统一在 [tokens.css](../../../src/styles/tokens.css) 中以 rpx 定义。
- H5 验证了遮罩和按钮关闭、保存失败及成功回显、长整型笔记 ID 保留、三种状态的单行布局，以及 320px 窄屏和暗色模式。App 编译通过。对应稿件为[详情与互动](http://10.18.55.35:8080/design-simplified.html#s-detail)。

### 接口联调时先比对请求目标

`POST /api/note/updateVisibility` 接收 `noteId` 和数字 `visibility`，值分别是 `0` 公开、`1` 仅自己可看、`2` 互关可见。页面调用 [updateNoteVisibility()](../../../src/api/modules/note.ts)，接口成功后才修改选中状态。笔记 ID 在请求体里保留原始长整数精度。

2026-11-23 排查时，手机报「请求方法不支持：POST」，[interaction.http](../../../http/interaction.http) 却返回成功。比较后发现，`.http` 使用的是 `10.18.29.108:8888`，`.env.development.local` 当时指向 `10.18.31.99:8888`。分别查两个服务的 `/v3/api-docs` 后，前者注册了 `POST /api/note/updateVisibility`，后者没有这个路由。问题来自请求目标服务版本不一致，不是页面的 HTTP 方法写错。修改开发地址后，需要重新启动 H5 代理或重新运行 App，确保新地址编入运行产物。

遇到「接口测试成功、App 失败」时，先比对实际请求的主机、路径和方法，再查对应服务器注册的路由。H5 开发通过 Vite 代理，App 从 `VITE_APP_API_BASE_URL` 取绝对地址。源码里有接口、某台服务返回成功，都不足以证明手机正在请求的服务已部署。

## 本轮工程变更记录（2026-11-23）

本节记录详情页和首页互动链路的实际落地结果，后续维护优先以源码和本节边界为准。

### 1. 详情页职责边界

`src/pages/note/index.vue` 是页面容器，继续持有以下页面级状态和副作用：

- 详情读取、错误状态、重试和页面生命周期。
- 关注、取消关注、点赞、收藏、删除笔记和修改可见范围的接口编排。
- `useNoteStore` 的首页卡片同步和“我的笔记”版本通知。
- 返回键、视频暂停、评论弹层、权限弹层和分享弹层之间的联动。
- 正文折叠测量，因为它依赖页面实例、`nextTick` 和 `uni.createSelectorQuery`。

没有新增 `useNoteDetail.ts` 或 `useNoteDetailActions.ts`。这些逻辑目前只服务详情页，抽成 composable 只会搬动文件位置，不能增加复用价值。

### 2. 详情业务区块组件

| 文件 | 负责什么 | 通信方式 |
| --- | --- | --- |
| `src/pages/note/common/NoteDetailContent.vue` | 标题、正文折叠、话题、地点和详情时间展示 | `props` 接收详情和折叠状态，`emit('toggle-content')` 发出展开意图 |
| `src/pages/note/common/NoteInteractionToolbar.vue` | 评论入口、点赞、收藏和底栏计数展示 | `props` 接收详情与进行中状态，`emit('comment')`、`emit('like')`、`emit('collect')` |
| `src/pages/note/common/NoteNavbar.vue` | 作者信息、关注按钮、分享、权限和删除菜单 | 只发语义化事件，接口仍由页面处理 |
| `src/pages/note/common/NoteVisibilitySheet.vue` | 三档可见范围选择、当前选中态和保存中状态 | `select` 交给页面调用接口，成功后页面回写详情 |
| `src/pages/note/common/NoteShareSheet.vue` | 互关好友横滑多选、发送卡片、复制口令、海报和收藏入口 | 分享面板维护短生命周期选择状态，发送结果按收件人回流 |
| `src/pages/note/media/components/NoteDetailVideo.vue` | 视频默认静音、暂停、恢复、加载失败和重试 | 页面传入媒体状态，通过 `pause` 暴露窄控制面 |
| `src/pages/note/media/components/CommentSection.vue` | 一级评论、回复分页、评论删除、评论点赞和评论数同步 | 评论区持有 `cmData`，通过事件和 `ref` 完成更新回流 |

页面只负责把这些组件连起来。组件不持有详情页的真实业务状态，也不直接改页面对象。

### 3. 纯工具函数抽离

详情时间格式化已经从页面移到 `src/utils/format.ts` 的 `formatNoteTime()`。

它只处理时间字符串，不读取页面状态、不调用接口、不操作 DOM，因此属于 `utils`。`measureContent()` 仍留在页面，因为它依赖页面节点和当前折叠状态。

判断标准如下：

- 纯输入输出的格式化和计算放 `utils`。
- 带响应式状态、生命周期和跨页面复用的逻辑才考虑 `composables`。
- 单页面专用的接口编排留在页面容器。

### 4. 评论删除和点赞回流

评论操作链路固定为：

```text
comment.vue 点击
  -> confirmDelete / confirmLike emit 意图
  -> commentSection.vue 调 API
  -> 接口成功
  -> commentRef.deleteComplete / likeComplete
  -> 先更新当前列表
  -> 再按已加载页重新 fetch 校准
```

删除一级评论会立即移除整楼，并同步楼层计数。删除后重新拉取用户此前已经加载的页，避免只拉第一页导致滚动位置和分页内容突然丢失。评论点赞先保存旧状态，失败时恢复旧心形和旧数量。

评论头像使用原生点击事件跳转用户主页。一级评论头像和楼中楼头像都调用 `openUserProfile(userId)`，通过 `/pages/user/index?id=...` 导航。评论里的 `@昵称` 仍然使用 `navigator`，两者都是 DOM 点击动作，和 `commentSection` 的自定义 `emit` 事件分开处理。

### 5. 首页虚拟滚动和断网恢复

首页 `HomeFeedView.vue` 已经使用虚拟列表控制可见卡片。此前卡片内部又使用 `t-image lazy`，断网恢复后图片节点没有立即触发加载，必须滚动才出现。

本轮处理：

- 移除首页卡片内部的第二层 `lazy`。
- 可视卡片使用 `noteId + cover.url` 作为 key，互动字段更新时复用节点，封面地址变化时才重新挂载图片。

虚拟列表负责挂载范围，图片组件负责加载图片，两者不再重复控制同一个懒加载时机。

### 6. 首页互动同步

`src/stores/note.ts` 只记录按账号和笔记 ID 索引的最小变化：

- 点赞状态和点赞数。
- 收藏状态和收藏数。
- 评论数。
- 删除标记。

首页发现流和关注流收到变化后，只更新对应卡片和本地缓存，不重新请求整页，也不重置滚动位置。切换账号时通过 `accountKey` 重建列表容器，避免旧账号数据混入。

### 7. 分享面板

分享面板按设计稿拆成两段：

- “分享给”：互关好友横滑，多选，支持部分发送失败后只重试失败的人。
- “分享到”：微信好友、朋友圈暂保持禁用占位，复制口令、生成分享图和收藏已经接通。

每个收件人使用独立 `clientMsgId`。发送结果丢失时重试沿用原 ID，避免服务端已成功但客户端没收到回执时重复落消息。

### 8. 关键接口结论

可见范围接口契约为：

```http
POST /api/note/updateVisibility
Content-Type: application/json

{"noteId":681,"visibility":2}
```

前端通过 `src/api/modules/note.ts` 发送 JSON 字符串，保留长整型 `noteId` 精度。若出现“请求方法不支持 POST”，先检查 `.env.development.local` 的 `PROXY_TARGET` 是否指向已部署该路由的后端实例，再检查 H5 代理和 App 绝对地址是否一致。

### 9. 验证记录

本轮通过：

```text
npm run type-check
npm run lint
npm run build:app
node scripts/check-note.mjs
node scripts/check-feed.mjs
```

其中详情脚本覆盖评论删除后先更新、后台分页校准、点赞失败回滚和详情长整数。首页脚本覆盖双流、快照刷新、缓存同步、虚拟滚动位置和断网重试。

### 10. 可复用业务分离提示词

```text
请按现有项目规范整理 Vue 页面代码。页面容器继续持有页面级状态、接口请求、权限、路由、Store 同步和生命周期。业务组件只负责一个完整 UI 区块，通过 props 接收数据，通过 emit 发出用户动作，不直接改父组件核心状态。纯格式化和计算放 utils。只有带响应式状态、生命周期并且确实会被多个页面复用的逻辑才放 composables。页面专用的接口编排、DOM 测量和返回键逻辑留在页面。先检查现有组件和工具函数，优先复用，避免为了减少行数制造抽象。请先列出状态归属、组件通信和文件改动，再按最小范围实现，最后给出验证结果。
```

## 本轮新增落地

### 评论草稿

评论输入草稿持久化在 `STORAGE_KEY.COMMENT_DRAFTS`。键由 `noteId:rootId:parentId` 组成，一级评论使用 `noteId:0:0`，回复使用对应楼层的根评论 ID 和父评论 ID。输入变化立即写入同步存储，重新打开同一笔记和同一回复目标时恢复。发送成功后只清理当前键，关闭键盘和离开弹窗会保留草稿。草稿没有过期时间，直到发送成功或被新的空输入覆盖。

### 分享链接与海报

`NoteShareSheet` 现在会读取微信分享提供商和外部预览地址。公开笔记在配置 `VITE_SHARE_PREVIEW_BASE_URL` 后，可以通过 `uni.share` 发送链接卡片。海报入口调用 `GET /note/{noteId}/share?refresh=true`，由后端 `PosterGenerator` 生成或刷新海报文件，再用于预览、保存相册和图片分享。

前端通过 `VITE_SHARE_PREVIEW_BASE_URL` 接收外部预览页地址，当前工程只负责组装 `?noteId=...` 并调用微信链接分享。预览页接口和页面由外部 Web 服务提供，服务端需要按公开可见性返回标题、正文摘要、封面和作者摘要。“打开 App”使用 `ys://note/{noteId}`，Universal Links 仍需在发布配置中补齐。

私信好友分享继续沿用现有 `ysnote:` 消息卡片和 `clientMsgId` 幂等机制，接收方点击卡片后按笔记 ID重新读取详情。

### 分享好友横向滚动

好友选择区使用横向 `scroll-view`。问题表现是好友节点已经排成一行，但手指横向拖动没有位移。原因包括好友内容层没有撑开滚动宽度、TDesign 按钮参与 flex 收缩，以及弹层外层拿走了 `touchmove` 事件。

当前处理方式是让好友层使用 `inline-flex + width: max-content + min-width: max-content`，按钮保持固定 flex 宽度，并在 `scroll-view` 上停止事件向弹层继续冒泡，同时保留滚动容器自己的触摸处理。按钮的 hover 背景和边框保持透明，避免横滑时出现整块按钮底色。

## 未解决的问题

### 评论滚动与视频循环时的位置变化

旧布局把 `<video :key="attempt">` 放在正文、评论共用的 `scroll-view` 中。滚动评论会改变这个滚动容器的 `scrollTop`，因此视频的页面占位也随内容上移。旧的 `ended()` 还会调用 `startPlayback(0)`，使 `attempt + 1`。由于 `attempt` 是视频节点的 key，这一步会销毁旧原生播放器，再创建新播放器。两件事可能在同一时刻发生，但 `scrollTop` 不会直接修改 `attempt`。

```text
旧布局：scroll-view [video、正文、评论]
评论滚动 → scrollTop 变化 → video 的页面占位移动
视频片尾 → ended → attempt + 1 → video 节点重建
```

用户曾观察到边滚动评论边循环播放时，视频像被顶上去后消失。App-vue 的视频由原生层绘制，uni-app 文档提示避免将它放入 `scroll-view`。目前只能确认旧布局同时存在滚动和节点重建两个条件，**尚未单独验证哪一个条件导致了那次消失**。因此不能写成“`scroll-view` 导致 `attempt` 增加”或“只要 `attempt` 增加就必然错位”。[uni-app scroll-view 文档](https://uniapp.dcloud.net.cn/component/scroll-view.html)

当前布局把 `NoteDetailVideo` 放在 `scroll-view` 外，只有正文和评论在其下方滚动。正常片尾改为对同一个播放器执行 `seek(0)`、`play()`，不改变 `attempt`。`attempt` 仍会在页面进入 `suspended` 或用户点击失败后的重新加载时增加。换言之，当前布局同时移除了“原生视频跟随评论容器滚动”和“每轮循环重建原生视频”两个条件。

后续若要确认旧问题的根因，需要在同一台安卓设备、同一条视频上分别只改变一个条件，记录 `scrollTop`、视频占位与原生播放器的实际位置，并观察片尾前后的节点身份。当前两项改动一起落地，无法凭现有观察给其中一项单独归因。

## 提交和工程文档留存

评论功能当时分为三次本地提交。`7510a45` 处理评论接口空列表字段，`4e859fd` 增加排序和分页，`29e9b2f` 接入发布、回复、点赞和删除。提交前移除了详情页触发 ESLint 的调试日志，类型检查和 ESLint 通过。

项目的 `docs/` 由 Git 忽略。此前同步 Obsidian 时，按相对路径比对文件，只将有差异的内容复制到 `01RedDotImatate/docs-yu-island-app`，再核对副本和项目源文件。工程笔记可以先在项目内更新，再按需同步副本。
