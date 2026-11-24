# 首页信息流工程总结

更新于 2026-11-23。本文以当前首页实现为准。组件之间的 props、事件和调用顺序见[首页目录结构与数据流向](../../../src/pages/index/docs/首页目录结构与数据流向.md)。

## 1. 当前进度

| 功能 | 已实现 |
| --- | --- |
| 发现与关注 | 两条流各自加载和保存浏览进度。发现允许游客浏览。关注流未登录显示登录入口，空态可以去发现或关注推荐作者。 |
| 首屏与刷新 | 有效缓存先展示，随后请求最新首屏。支持下拉刷新和失败重试，有旧内容时保留列表。 |
| 游标分页 | 触底或点击「继续加载」加载下一批。按笔记 ID 去重，检测游标未推进，末页停止请求。发现流的快照版本变化时，用当前响应整页替换。 |
| 双列布局 | 新卡片测量完成后再提交布局。普通翻页追加到较矮列，首屏和刷新重建双列。 |
| 窗口化与切页 | 两条流各自使用常驻 `scroll-view`，只渲染视口及上下缓冲区内的卡片，外层保留完整内容高度。发现与关注支持横滑跟手和吸附，分别记住滚动位置。 |
| 手势互斥 | 横滑方向锁定后暂停 refresher 和纵向事件继续处理，取消或横向过渡结束后恢复。 |
| 刷新超时 | 请求层和首页刷新 UI 共用 `REQUEST_TIMEOUT` 的 15 秒时限。刷新 UI 超时后收起指示器并显示反馈，晚到的回调只能清理属于自己那一轮的刷新状态。 |
| 账号隔离 | 切换账号时重建两条流并清空滚动记录。旧实例卸载后会拦截晚到的请求或测量结果。 |

## 2. 关键实现

### 加载、缓存与防重入

每个 `HomeFeedView` 通过自己的 `scroll-view` 监听 `scroll`、`scrolltolower` 和 `refresherrefresh`。滚动位置只写入当前组件，触底和刷新只转发给所属流。两个流组件的加载逻辑仍由 `useHomeFeed` 管理，视图内的重试和继续加载分别通过 `retry`、`more` 事件交给所属流组件。

首屏、翻页、刷新和重试都进入 `useHomeFeed.loadPage()`。`initialized` 记录首屏是否已启动。每条流的 `busy` 在首次等待前置为 `true`，覆盖缓存恢复、接口请求、测量和布局提交，期间新的加载触发直接返回。`finally` 清理 `busy` 和加载阶段。请求失败时记住失败阶段，重试沿用该阶段，翻页失败保留原游标。

首屏缓存按账号和流类型隔离，有效期 30 分钟，保存列表、游标、末页状态和推荐作者。恢复时重新测量，测量失败时按样式令牌估算尺寸。网络请求成功且新卡片测量通过后，替换布局并写入新快照。普通翻页只追加到内存中的布局。缓存过期在读取时判断。

### 卡片测量与窗口化

`HomeFeedView` 通过 `defineExpose` 暴露 `measure(notes)`。流组件把 `list.value!.measure(notes)` 传给 `useHomeFeed`。测量区复用正式卡片，通过一次节点查询读取整批卡片宽高与列间距，结束后清空临时节点。普通翻页只测量去重后待追加的卡片。

`useHomeFeedLayout` 按笔记 ID 匹配实测高度，由 `useWaterfall` 提交列布局。两列同高时优先放左列，追加时保留已有卡片的列和坐标。最终用 `state` prop 把 `view.columns` 和 `view.contentHeight` 传回视图。

视图以本容器的 `scrollTop`、实际可视高度和内容起点计算窗口，使用卡片的顶部和底部判断是否与窗口相交。外层按完整列高占位，离屏节点卸载时容器滚动高度保持稳定。布局数据仍保留在内存中，挂载节点数和内存占用需要分别验证。

### 页面隐藏与返回

`onHide()` 更新首页可见状态并取消横滑，`onShow()` 恢复页面可见状态。发现和关注各自保留滚动容器和位置。离开前发出的刷新请求可以继续，请求和测量成功后由 `loadPage('refresh')` 提交新布局。返回时，底部的「正在加载」仍可以反映请求尚未完成。

### 从详情返回时收起下拉指示器

复现步骤是首页下拉刷新，在接口还没返回时点进笔记，再返回首页。H5 用延迟响应稳定复现，返回后顶部仍转圈，刷新区域的高度还是 `45px`。

首页被详情页覆盖时，首页组件和 `scroll-view` 的实例继续保留。此前同一轮渲染把 `refresher-enabled` 和 `refresher-triggered` 都变成了 `false`。当前 uni-app 滚动组件收到 `triggered=false` 时会尝试复位，但如果下拉已禁用，就会跳过这一步。返回时重新启用下拉，旧的指示器随之重新显示。

[HomeFeedView.vue](../../../src/pages/index/feed/components/HomeFeedView.vue) 把「是否允许下拉」和「给 `scroll-view` 的启用值」拆成两个状态。离开时先让 `stopRefreshing()` 将 `pullRefreshing` 设为 `false`。等 Vue 更新子组件的 props，再禁用下拉。返回后根据当前页面状态重新启用。

```ts
const canRefresh = computed(() => props.readable && props.interactive)
const refresherEnabled = ref(canRefresh.value)

watch(canRefresh, async enabled => {
  if (!enabled) {
    stopRefreshing()
    // 滚动容器禁用下拉后会跳过复位，先让它收到 triggered=false。
    await nextTick()
  }
  refresherEnabled.value = canRefresh.value
})
```

- `refresher-triggered` 控制顶部指示器，`refresher-enabled` 控制是否接受下拉手势。数据请求由 `useHomeFeed` 的 `busy` 和加载阶段管理。下拉指示器可以先结束，请求结果仍可更新列表。
- `nextTick()` 等的是 Vue 把复位值传给子组件。`stopRefreshing()` 同时递增 `refreshRunId`，让旧刷新失效。`onRefresh()` 在发请求前检查批次，在 `finally` 里也只清理自己的定时器和指示器，避免旧回调误关新一轮刷新。

修复后用同一组 H5 延迟响应测试复查。接口仍在途时返回，指示器已经收起，刷新区高度为 `0px`。旧响应完成后可再次下拉并发出新请求。本次还通过了 `node scripts/check-feed.mjs`、类型检查、改动文件的 ESLint 检查和 App 编译。安卓真机按相同路径复测。

### 详情互动回写首页

首页卡片的点赞事件现在沿着 `HomeNoteCard → HomeFeedView → HomeDiscoverFeed / HomeFollowingFeed → useHomeFeed.toggleLike()` 进入现有点赞接口。点击后先用旧状态快照计算下一状态并写入 `useNoteStore.feedChanges`，两条信息流和本地首屏缓存立即回显。接口成功后再用服务端结果校准，失败时恢复快照。每条流只对同一笔记保留一个进行中的点赞请求，失败不污染其他卡片，也不重新拉整页。

详情修改可见范围成功后也写入同一份变化记录。公开状态写入 `hidden: false`，仅自己可看和互关可见写入 `hidden: true`。信息流收到变化后从布局和缓存中移除对应卡片，页面滚动位置保持原有容器状态。这个同步只处理当前已加载内容，后续接口响应仍由服务端可见性过滤。

### 整张卡片点击与点赞按钮冒泡

首页卡片根节点承担打开详情的点击：

```vue
<view class="home-note-card" @click="emit('open', note.id)">
```

红心按钮仍然属于卡片内部，但它的动作是点赞。按钮使用 `@click.stop`：

```vue
<t-button @click.stop="emit('like', note.id)" />
```

点击红心时，事件会停在按钮，不再继续触发卡片根节点的打开详情逻辑。点击封面、标题、作者区域和卡片空白区域时，事件会继续到卡片根节点，统一进入详情页。

### 点赞后的卡片屏闪

点赞只改变卡片对象里的 `liked` 和 `likeCount`。此前 `HomeFeedView` 监听列数据变化后递增 `renderRevision`，同时把它拼进每张卡片的 `key`。因此任意互动变化都会让可视卡片的 key 全部改变，Vue 会卸载并重建这些卡片，图片节点也会重新挂载，表现为红心点击后短暂屏闪。

当前 key 只使用笔记 ID 和封面地址：

```vue
:key="`${card.item.id}:${card.item.cover.url}`"
```

点赞、收藏和评论数变化会复用原节点。封面地址真的变化时才重建对应卡片。图片失败后的重新加载仍由图片组件自己的重试入口负责，不再用所有列表数据变化触发整批重建。

## 3. 验证与待接入

- **本轮通过** — `node scripts/check-feed.mjs`、`npm run type-check`、`npm run lint`、`npm run build:h5`、`npm run build:mp-weixin` 和 `npm run build:app`。H5 自动化覆盖双流隔离、快照切换、分页去重与重试、缓存恢复、卸载后旧响应、滚动恢复、横滑方向锁定、刷新互斥和详情返回。
- **已接详情** — 卡片的 `open(id)` 已转发到详情路由，详情互动和删除结果通过 `useNoteStore` 回写首页已加载卡片和缓存。详情修改可见范围接口也已接入详情页。
- **待补首页业务入口** — 首页搜索提交仍未接接口和结果页。卡片直接点赞、详情可见范围变化后的卡片移除已经接入。短页存在下一页时保留「继续加载」按钮，不能只依赖滚动触底。
- **待验证平台** — 微信小程序和 App 的手势、区域下拉刷新和滚动性能仍需目标真机复测。本轮没有把 H5 自动化结果替作真机结论。

## 4. 修改入口

| 想改的功能 | 文件 |
| --- | --- |
| Tab、页面生命周期、触底和滚动恢复 | [index.vue](../../../src/pages/index/index.vue) |
| 下拉指示器复位与超时反馈 | [HomeFeedView.vue](../../../src/pages/index/feed/components/HomeFeedView.vue) |
| 横向跟手、预览与吸附 | [HomeFeedPager.vue](../../../src/pages/index/pager/HomeFeedPager.vue) |
| 发现、关注与登录差异 | [HomeDiscoverFeed.vue](../../../src/pages/index/feed/HomeDiscoverFeed.vue)、[HomeFollowingFeed.vue](../../../src/pages/index/feed/HomeFollowingFeed.vue) |
| 加载阶段、游标、重试与提交 | [useHomeFeed.ts](../../../src/pages/index/feed/composables/useHomeFeed.ts)、[feed.ts](../../../src/api/modules/feed.ts) |
| 首屏缓存和尺寸估算 | [cache.ts](../../../src/pages/index/feed/utils/cache.ts)、[cardSize.ts](../../../src/pages/index/feed/utils/cardSize.ts) |
| 卡片实测、窗口化与列布局 | [HomeFeedView.vue](../../../src/pages/index/feed/components/HomeFeedView.vue)、[useHomeFeedLayout.ts](../../../src/pages/index/feed/composables/useHomeFeedLayout.ts)、[useWaterfall.ts](../../../src/pages/index/feed/composables/useWaterfall.ts) |
