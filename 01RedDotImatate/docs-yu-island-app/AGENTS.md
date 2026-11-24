# AGENTS.md

本仓库不跟踪 `.workbuddy/` 和 `docs/`，补充资料缺失时以本文件为准。任何代码改动前先读本文件。

## 必须执行

- 设计基准 375px，尺寸用 rpx（设计值×2）；宽度自适应，用 flex / 百分比 / min-max-width / 安全区 env，禁止把实测像素写成组件固定宽度。
- 页面根节点必须绑定 `appearance.themeClass`，否则系统主题切换不完整。
- App 启动顺序固定：`#ifdef APP-PLUS` 内先 `plus.nativeUI.setUIStyle('auto')`，再注册 `uni.onThemeChange`；顺序反了会导致部分机型收不到主题事件。
- 主题唯一来源是 `useAppearanceStore`；页面和组件不得自建亮暗状态。
- 主题字段缺失时保留上次主题：`normalizeTheme(value) ?? readSystemTheme(appearance.theme)`；禁止 `|| 'light'`。
- 原生导航同步只由 `App.vue → syncNativeThemeAssets` 负责；页面禁止调用 `setTabBarItem`、`setStatusBarStyle`。
- 禁止 `any`（ESLint error）；禁止页面直接调 `uni.request`，请求走 `src/api/modules/*`。
- 颜色、字号、间距只从 `src/styles/tokens.css` 取；禁止裸色值和默认调色板色。控件写完整类名：`btn-01-primary`、`inp-01-field`、`ty-01-display`、`gap-space-16`。
- UI 用 TDesign，模板直接写 `t-*` 标签（easycom 已配置），不要 import；尺寸用 `t-class` 和项目编号类，禁止页面 `style` 改尺寸。
- 注释解释「为什么」，不复述「设置 xx」。
- 禁止从 Git 历史恢复旧全局样式；只按需恢复业务逻辑。

## 开发约束

- 页面按页面壳、公共组件、功能模块分层，子目录按需设置；数据流按功能拆解，禁止总图串联全部文件。
- composable 跨模块复用才放公共目录，单模块使用时归属对应模块。
- 兜底仅覆盖已确认场景，禁止为未知情况随意加默认值、兼容分支或重试。
- 命名：页面 `src/pages/<模块>/index.vue`；公共组件 `src/components/common/AppXxx.vue`（PascalCase，文件名同组件名）；composable `useXxx.ts`；store 用 `useXxxStore`；API `src/api/modules/<域>.ts`；工具 `src/utils/<域>.ts`。
- 职责：`request.ts` 只管通用请求；跨页状态进 Store；可复用逻辑进 composable；纯计算/格式化进 utils；颜色/尺寸进 tokens。
- 边界：页面只调 API 函数；store 不放页面局部状态；composable 不放模板、页面文案和 TDesign 结构。
- 样式：`tokens.css` 管变量，`buttons.css`/`inputs.css`/`typography.css` 管编号类，`tdesign-theme.css` 管映射；页面只消费变量和语义类。
- 选择：单页用先写页内；两页以上抽 `components/common`；跨页共享放 Store。
- 版本：`vue`/`@vue/shared` 锁 3.4.21，`pinia` 锁 2.1.7，`@dcloudio/*` 同版本，`vite` 锁 5.2.8；Tailwind 只引入 `theme.css` + `utilities.css`，不注册额外插件。
- 升级任何依赖都要先过 `npm run build:h5` + `npm run build:mp-weixin`；提交前 `npm run type-check && npm run lint` 必须全绿。
- 按已确认的接口契约和调用方编写代码。新增判空、默认值、兼容分支或重试时，在变更说明中写明触发条件和依据。
- 外部数据需要校验或兼容时，在对应的 API、存储或平台适配层处理一次。下游复用处理后的结构。
- 只有当前层能恢复、转换或呈现错误时才捕获。禁止用 `catch { return [] }` 把请求失败变成成功空结果。
- 重构兜底逻辑时，沿调用链确认成功空数据、请求失败、字段缺失分别会发生什么，保留已确认的线上兼容行为。
