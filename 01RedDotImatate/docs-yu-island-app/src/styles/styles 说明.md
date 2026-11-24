## 样式分工

| 体系                   | 控制对象               | 识别的变量     | 使用方式                                                      |
| ---------------------- | ---------------------- | -------------- | ------------------------------------------------------------- |
| 设计令牌               | 颜色、字阶、间距与圆角 | `--ys-*`       | 在 `tokens.css` 定义数值和用途，六级字阶与中文无衬线字体栈    |
| Tailwind @theme inline | 页面展示与布局         | 令牌的语义映射 | `bg-brand-500`、`text-title`、`px-page`、`rounded-card`       |
| TDesign --td-* 映射    | t-xxx 组件配色         | `--td-*`       | 直接写 `<t-button>`、`<t-input>`；通过编号 class 选择项目尺寸 |

## 编号与文件

- tokens.css：颜色、字号、组件几何、间距的唯一数值来源。375px 设计值乘 2 写为 rpx，行高使用比例。
- buttons.css：BTN-01—08，使用 t-class；按钮保持默认 medium，编号 class 映射项目尺寸。不要同时传其他 size。
- inputs.css：INP-01—04 的外壳与输入样式；内部 t-input 使用 t-class="inp-control"，borderless。多行使用 t-textarea autosize。
- typography.css：TY-01—06，按下表使用；字重可用 ty-weight-regular / semibold / bold 明确覆盖。
- tailwind.css：颜色、文字与间距工具类，不引入 Preflight。

| 编号   | class                      | 375px 基准规范                                               |
| ------ | -------------------------- | ------------------------------------------------------------ |
| BTN-01 | btn-01-primary             | 高 44，左右 20，14/600；theme="primary"                      |
| BTN-02 | btn-02-secondary           | 高 44，左右 16，14/600；variant="outline"                    |
| BTN-03 | btn-03-small               | 高 32，左右 10，12/600，圆角 10                              |
| BTN-04 | btn-04-tag                 | 高 24，左右 10，12/400；--tab 变体高 30，--selected 为选中态 |
| BTN-05 | btn-05-inline              | 高度随行高，左右 0，14/400；variant="text"                   |
| BTN-06 | btn-06-icon                | 34×34；shape="circle"、variant="text"                        |
| BTN-07 | btn-07-tabbar / btn-07-tab | t-tab-bar / item，内容高 51，安全区独立，不把截图宽度写死    |
| BTN-08 | btn-08-switch              | t-switch，46×28                                              |
| INP-01 | inp-01-field               | 单行高 48，左右 14                                           |
| INP-02 | inp-02-affix               | 单行高 48，上右下左 0/6/0/14                                 |
| INP-03 | inp-03-textarea            | 最小高 96，上下 12，左右 14，随内容增高                      |
| INP-04 | inp-04-title               | 单行高 48，上右下左 0/14/0/0，字重 600                       |
| TY-01  | ty-01-display              | 24 / 行高 1.6 / 700                                          |
| TY-02  | ty-02-title                | 19 / 行高 1.4 / 700                                          |
| TY-03  | ty-03-subhead              | 16 / 行高 1.6 / 600                                          |
| TY-04  | ty-04-body                 | 14 / 行高 1.6 / 400                                          |
| TY-05  | ty-05-label                | 12 / 行高 1.6 / 600                                          |
| TY-06  | ty-06-meta                 | 10 / 行高 1.6 / 400                                          |

输入状态：inp-state-focused / inp-state-error / inp-state-disabled。错误文案放在外壳外，避免撑破固定单行高度。跨端聚焦使用 focus/blur 切换状态类。

字体优先 MiSans、鸿蒙黑体、苹方、微软雅黑 UI 等设备已安装字体，最后回退 system-ui / sans-serif。未打包外部字体，设备间字形可不同。控件和正文共用同一字体变量。

## 间距命名

统一刻度：0 / 4 / 8 / 12 / 16 / 20 / 24 / 28 / 32 / 40 / 48 / 56 / 64。

- gap-space-16：元素间距 16，落成 32rpx。
- p-space-16 / px-space-16 / py-space-16：四边 / 左右 / 上下内边距。
- mt-space-16 / mx-space-16 等：对应方向的外边距。
- gap-x-space-16 / gap-y-space-16：横向 / 纵向间距。

原有 Tailwind 数字刻度保持不变：gap-4 与 gap-space-16 等价。space 后面的数字是设计稿逻辑 px，禁止把 gap-16 当成 16px。

通用布局才使用 4pt；编号组件里的 6 / 10 / 14 内边距按设计规范保留。边框、图标光学微调、安全区不机械吸附网格。

## 预览与用法

打开 /pages/dev/ui?section=type 查看字体；section=buttons / inputs / spacing 对应其他规范。

```vue
<t-button t-class="btn-01-primary" theme="primary">发布笔记</t-button>
<view class="inp-01-field">
  <t-input t-class="inp-control" placeholder="请输入内容" borderless />
</view>
<text class="ty-04-body">正文</text>
<view class="flex gap-space-16 p-space-16">...</view>
```

## 首页试作

- 顶部复用 components/common/AppNavbar.vue，首页通过 tabs 配置两个 TDesign 文字按钮，48 高，16px 字号，选中 700 / 未选中 400。App 端不依赖 TabPanel 注册；首页搜索、爱心、关注空态均使用本地 TDesign 官方图标位图，不依赖远程字体。标签文字间距 24，由左右各 8 的按钮内边距与 8 的容器 gap 组合，按钮热区为 48；搜索图标 21，触区 44。
- 原生 tabBar 保留在 pages.json：App/H5 高 52px、图标 22px、文字 10px、图文间距 2px，安全区由系统处理。微信原生 tabBar 的字号和高度由平台控制，不通过 CSS 强制覆盖。
- 原生图标来自 TDesign 官方 home / edit / mail / user，81px 透明位图、明暗各两态。生成脚本从 tokens.css 取色，运行时用 setTabBarItem 切换深浅资源。

## 系统暗色模式

系统主题通过 utils/theme.ts 统一读取：App 优先 getDeviceInfo().osTheme，其次兼容 getSystemInfoSync 的 osTheme / hostTheme / theme。读取不到有效值时保留上次主题，避免返回前台后把已收到的暗色覆盖成亮色。

所有实际页面的根节点必须绑定 appearance.themeClass（ys-theme-light / ys-theme-dark），页面背景、卡片与 TDesign 变量显式继承该主题；不只依赖 WebView 的 prefers-color-scheme。开发预览页仍可手动选择局部明暗样例。

App.vue 在 APP-PLUS 平台启动时先调用 plus.nativeUI.setUIStyle('auto') 开启原生跟随系统，再注册 uni.onThemeChange；返回前台时重新读取。原生底栏、导航栏配色从 tokens.css 生成的 theme.json 读取并由 darkmode 随系统切换，native-front 是系统栏 API 要求的纯黑/白前景色。syncNativeThemeAssets 只同步 PNG 底栏图标和 App 状态栏，页面不调用。

系统主题事件立即应用并在 nextTick 后补同步；返回前台时读取一次系统主题。页面、卡片、首页顶部使用 180ms 颜色过渡，减少动画的系统偏好下关闭过渡。

主题状态保留旧版 isDark 键，theme 使用计算值；原生同步入口统一校验运行时值，缺失时读取系统主题。可运行 npm run test:theme 回归旧快照与非法输入，防止 palette[undefined] 导致 tabColor 异常。theme.json 内容未变不重写，变更时使用原子替换，减少构建/热更新竞争。
