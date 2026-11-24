# scroll-view 与页面滚动选型

uni-app 里两种滚动方式的能力对比。背景是 webview 两层结构下的通信开销，见[窗口滚动和页面级滚动](窗口滚动和页面级滚动.md)。

| 能力 | scroll-view（当前方案） | onPageScroll 页面滚动 |
| --- | --- | --- |
| 运行时开关滚动 | ✅ `:scroll-y="!fullscreen"` | ❌ 无原生开关，只能靠 touch 拦截，不可靠 |
| 滚动事件 | `@scroll`，只在这个容器内滚动才触发 | 全局页面滚动才触发 |
| 滚动位置读写 | `scroll-top` 属性可控、`uni.createSelectorQuery` 取 | `uni.pageScrollTo`、`onPageScroll` 里的 `scrollTop` |
| 触底加载 | `@scrolltolower` | `onReachBottom` |
| 和全屏图片手势共存 | ✅ 可以锁容器 | ❌ 很难彻底隔离手势 |

## 怎么选

- **页面滚动**：长列表、无限瀑布流。原生滚动不经过 JS，性能更好；`onReachBottom`、`onPullDownRefresh`、`uni.pageScrollTo` 都是现成的。本项目首页属于这种。
- **scroll-view**：内容有限，但需要冻结滚动、和手势配合、或者"上下固定中间滚"的布局。本项目详情页属于这种：全屏图片要关掉背景滚动（`:scroll-y="!fullscreen"`），捏合拖动要和滚动抢控制权。

uni 文档提到"webview 渲染下区域滚动性能不及页面滚动"是成立的，但要按内容量级判断：单篇详情的内容量远小于无限信息流，这点性能差异可以接受。

## 横向好友列表为什么不能滑

横向 `scroll-view` 不能只看子节点有没有排成一行，还要确认滚动容器内部的实际内容宽度大于可视宽度。TDesign 按钮默认可能参与 flex 收缩，弹层外层的 `touchmove` 也可能先把手势截走。

当前项目的处理顺序是：好友内容层使用 `inline-flex` 和 `width: max-content`，每个按钮设置固定的 `flex-basis`，`scroll-view` 自己接收横向触摸事件，外层只阻止事件继续传给弹层。排查时优先测 `clientWidth`、`scrollWidth`、`overflow-x` 和首个按钮的实际宽度。
