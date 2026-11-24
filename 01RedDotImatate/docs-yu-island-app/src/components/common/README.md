# 公共导航

| 文件                   | 用途                                             |
| ---------------------- | ------------------------------------------------ |
| `AppNavbar.vue`        | 页面层导航，支持标题、任意数量的 Tab、搜索与插槽 |
| `app-navbar.css`       | 导航样式，只消费 `styles` 中的公共令牌           |
| `native-navigation.ts` | 原生底栏、标题栏、状态栏的主题与图标同步         |

## 顶部使用

```vue
<AppNavbar
  v-model="active"
  v-model:keyword="keyword"
  :tabs="[
    { value: 'discover', label: '发现' },
    { value: 'following', label: '关注' }
  ]"
  searchable
  search-placeholder="搜索笔记、用户"
  @search="onSearch"
/>
```

页面设置初始 active，值与 tabs 中的 value 对应。点击 Tab 更新 v-model 并触发 change；搜索提交触发 search(keyword)，取消会清空 keyword 并提交空字符串。

```vue
<AppNavbar title="发布笔记" left-icon="chevron-left" right-text="存草稿" @left="onBack" @right="onSaveDraft" />
```

- 左侧图标按钮使用 `btn-06-icon`；右侧文字按钮使用 `btn-05-inline`，文字使用 `ty-05-label`。图标按钮（包括可选的右侧搜索图标）仍使用 `btn-06-icon`。
- `leftIcon` 接受 TDesign 图标名或本地图片路径，`leftLabel` 默认为“返回”。组件只触发 `left` / `right` 事件，跳转与保存由页面处理。
- 有左侧图标或 `left` 插槽时，默认标题使用 `ty-04-body`；否则使用 `ty-03-subhead`。标题默认靠左；需要居中时传 `title-align="center"`。Tab 继续居中并保留原有字阶。
- `titleClass` 可直接选择完整的项目字体类，例如 `title-class="ty-04-body ty-weight-bold"`；复杂内容通过 `center` 或 `content` 插槽为每段文字分别指定字体，无需为每种页面新增组件参数。
- 内置搜索输入和搜索文字使用 `ty-05-label` 字阶。两种设计稿搜索排版可通过 `content` 插槽组合，操作按钮使用 `btn-05-inline`。
- `tabs` 优先于 `title`，每项为 `{ value, label, disabled? }`。
- `left`、`right` 用于单个常规操作；`center` 替换中间内容；`content` 替换整行。
- `sticky` 默认 true；`safeAreaTop` 默认 true，由组件处理状态栏空间。不要在父页面再加一份状态栏占位。
- 组件内嵌在预览区时，使用 `:sticky="false" :safe-area-top="false"`。
- 使用页面层导航的页面需要 `navigationStyle: "custom"`；仍使用原生标题栏的页面不必替换。

## 仅显示状态栏空间

```vue
<AppNavbar :show-content="false" />
```

`showContent` 默认 true；设为 false 时不渲染导航行，包括它的插槽与搜索控件，仅保留顶部状态栏空间。微信小程序也不会再为胶囊额外预留导航行高度。

导航内容区基准高度为 48px（375px 设计宽下的 `96rpx`），默认左右内边距为 16px；自定义 `content` 插槽自行安排内边距。

导航行使用令牌高度，左右操作区填满行高，中间区与 Tab 列表使用 flex 垂直居中。Tab 文字采用块级排版，图标内部容器消除行内基线影响，避免首页标题与搜索图标上下错位。自定义插槽同样应使用 `flex items-center`，不要以 `padding-top` 或位移补偿对齐。

设计稿中状态栏的 46px 不写成固定值。组件读取 `uni.getWindowInfo().statusBarHeight`，以设备实际 px 占位，并在窗口尺寸变化时重新读取；系统未返回有效高度时使用 `env(safe-area-inset-top)` 兜底。状态栏时间、信号、电池由系统显示，组件只负责留出空间。内嵌预览或已有原生栏负责占位时传 `:safe-area-top="false"`，避免重复占高。

## 底部使用

原生 tabBar 的入口、文字和尺寸仍在 `src/pages.json` 配置，不渲染一个额外的 Vue 底栏。

App.vue 调用 `syncNativeThemeAssets` 同步 PNG 底栏图标与 App 状态栏；标题栏和底栏配色由 `theme.json` + darkmode 自动切换，页面无需接入。

预览入口：`/pages/dev/ui?section=navigation`。

公共导航的接入方式、调用关系和排查流程以本文件及 `AGENTS.md` 为准。
