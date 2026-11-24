# 屿社区 App（前端）

社区分享类 App 客户端。**只交付 App（iOS / Android）**，`dev:h5` 仅用于本地快速预览样式，不作为验收依据。

当前已完成设计令牌、TDesign 控件样式、系统明暗主题同步、顶部公共导航和原生底部 tabBar。首页、发布、消息和个人页目前只保留页面壳与导航，业务内容按需求逐页开发。

日常 class 用法见 [样式说明](src/styles/styles%20说明.md)。`.workbuddy/` 与 `docs/` 是本地辅助目录，不纳入版本库。

## 技术栈

| 层   | 选型                                                   | 说明                                                                           |
| ---- | ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 框架 | uni-app 3 + Vue 3.4.21 + TypeScript                    | `@dcloudio/*` 全线锁 `3.0.0-5030420261029001`，**不要单独升级**                |
| 构建 | Vite 5.2.8                                             | 被 `@dcloudio/vite-plugin-uni` 锁定，升级会炸产物                              |
| UI   | TDesign Uniapp（`@tdesign/uniapp`）                    | easycom 按需加载，模板里直接写 `t-button`                                      |
| 样式 | TailwindCSS v4                                         | CSS-first 配置，由 `weapp-tailwindcss` 编译，同时负责 rem→rpx 与小程序类名转义 |
| 状态 | Pinia 2.1.7                                            |                                                                                |
| 规范 | ESLint 9 + Prettier + husky + lint-staged + commitlint | 口径与 `heima` 仓库一致                                                        |

## 快速开始

```bash
npm install          # Node >= 18
npm run dev:h5       # 浏览器开发，http://localhost:5173
npm run dev:mp-weixin# 小程序开发，用微信开发者工具打开 dist/dev/mp-weixin
npm run dev:app      # 只编译并监听 App 资源；真机运行请在 HX 打开项目根目录
```

```bash
npm run type-check   # vue-tsc 全量类型检查
npm run lint         # ESLint，警告也算失败
npm run format       # Prettier
npm run build:h5 / build:mp-weixin / build:app
npm run check:all    # Codex/Node 可直接运行的 feed、详情和主题回归脚本
```

`scripts/check-*.mjs` 不依赖 HBuilderX 或运行中的 App，直接在项目根目录用 Node 执行。Codex 中使用 `npm run check:all` 即可一次跑完全部回归脚本；单项检查可用 `npm run check:feed`、`npm run check:note` 或 `npm run check:theme`。

提交前 `npm run type-check && npm run lint` 必须全绿（husky 会拦）。

### 环境变量

公共默认值放 `.env`，开发和生产的差异分别放 `.env.development`、`.env.production`。个人后端地址、地图 Key 和联调开关放 `.env.development.local`，该文件已被 `.gitignore` 忽略。首次配置时复制模板；已有本地配置时按需合并：

```bash
cp .env.example .env.development.local
```

H5 开发请求 `/api`，由 Vite 代理到 `PROXY_TARGET`，保留 `/api` 路径；因此代理目标只填后端 origin（例如 `http://192.168.1.10:8888`）。App / 小程序直接请求 `VITE_APP_API_BASE_URL`，模板通过 `${PROXY_TARGET}/api` 复用同一个后端地址。上传、抽帧和普通业务接口共用后端，不再单独配置媒体服务地址。

环境文件的覆盖顺序为 `.env` → `.env.local` → `.env.[mode]` → `.env.[mode].local`，启动进程已有的环境变量优先级最高。使用 `.env.development.local` 可覆盖开发配置，且不会影响生产构建。修改后重启开发服务；App / 小程序需要重新编译。

通过 `import.meta.env.DEV` 判断开发状态，无需手动设置 `NODE_ENV` 或重复维护环境标记。Mock 默认关闭；需要时在本地设置 `VITE_USE_MOCK=true`。微信入口默认关闭，开放平台配置就绪后设置 `VITE_WECHAT_LOGIN_ENABLED=true`；开发联调可填写与后端约定的 `VITE_WECHAT_DEV_CODE`，留空则正常授权，生产构建不会启用旁路。

上线前在 `.env.production.local` 或构建环境中填写实际的 `VITE_API_BASE_URL`、`VITE_APP_API_BASE_URL` 和地图 Key，接口地址需包含后端要求的完整路径；仓库中的生产域名仅为占位值。`VITE_` 变量会随客户端构建公开，不能用于保存服务端私密凭据。

## 目录结构

```
├── scripts/gen-tabbar-icons.mjs   tabBar 图标生成：TDesign 官方图标 path → 81×81 PNG（改图标后重跑）
├── src/
│   ├── api/request.ts             请求层：token、超时、业务码、401、错误归一
│   ├── api/modules/               按业务域划分的接口（按需新建）
│   ├── components/common/         公共顶部导航与原生导航同步
│   ├── constants/                 业务限制、媒体上限、存储 key、业务码
│   ├── pages/                     4 个 tab 页（index / publish / message / mine）
│   ├── pages/dev/ui.vue           设计系统自检页（令牌、控件、间距、导航预览）
│   ├── static/tabbar/             底部栏图标（普通 + 选中两态）
│   ├── stores/                    Pinia 入口 + appearance（系统主题）
│   ├── styles/
│   │   ├── tokens.css             本次设计稿的明暗配色（唯一色值来源）
│   │   ├── tdesign-theme.css      配色 → TDesign 官方颜色变量
│   │   └── tailwind.css           Tailwind 入口与颜色工具类别名
│   ├── types/                     api 响应与分页类型
│   └── utils/                     storage、toast、format、theme
└── AGENTS.md                      仓库编码与跨端约束
```

## 设计规范与全局样式

当前采用项目自己的设计规范：tokens.css 统一定义明暗颜色、字阶和尺寸；tdesign-theme.css 映射官方主题变量；buttons.css、inputs.css、typography.css 落实编号规范；tailwind.css 提供语义布局工具类。

控件复用 TDesign 的交互能力，通过编号 class 选择项目样式。旧 common.scss、variables.scss、components.css 和旧展示类不再使用，也不从历史版本恢复。

系统主题由 appearance Store 统一提供。App 启动时先调用 plus.nativeUI.setUIStyle('auto')，再监听主题事件；页面绑定主题类，原生导航栏和底栏读取从令牌生成的 theme.json 并由 darkmode 自动切换。syncNativeThemeAssets 只补 PNG 底栏图标和 App 状态栏，页面无需调用。

组件预览入口为 `pages/dev/ui`，可通过 `section=navigation`、`type`、`buttons`、`inputs`、`spacing` 选择内容。

## 当前已完成的基础设施

- 设计令牌：颜色、6 级字体、按钮、输入框、间距、圆角、阴影。
- TDesign 适配：easycom、主题变量映射、编号 class 和 `t-class` 约定。
- 公共导航：[AppNavbar.vue](src/components/common/AppNavbar.vue) 支持 Tab、标题、搜索、左右操作和状态栏安全区。
- 原生底栏：[pages.json](src/pages.json) 管理 4 个 Tab；`native-navigation.ts` 只同步暗色图标和 App 状态栏。
- 主题同步：App 先开启 `plus.nativeUI.setUIStyle('auto')`，再由 `useAppearanceStore` 管理亮暗主题。
- 基础工程服务：请求封装、存储封装、提示封装、业务常量和 TypeScript 类型。

加载/空/失败状态、图片与头像失败降级、上传草稿、登录态、详情页和消息业务暂不实现，等对应页面开始开发时再按实际需求补充。

## 跨端尺寸（普通 uni-app）

采用统一编译链路：CLI 和 HBuilderX 都使用本项目 `node_modules` 中锁定的 uni-app 编译器及 Tailwind 插件。`src/vite.config.ts` 仅转发根配置；根配置将 `UNI_CLI_CONTEXT` 统一到项目根目录，避免 HX 环境下平台插件转而加载 HX 内置的另一份 `uni-cli-shared`。否则 easycom 的初始化与匹配会落在不同模块实例中，TDesign 标签无法解析，组件自身的字体、间距和布局样式也不会生成。

本方案保留两边共用、锁定版本的 `WeappTailwindcss`，不假设 HX 会原生编译 Tailwind v4。单位选项集中在 `cssOptions`，不要再注册其他 Tailwind 编译插件。

### App 真机调试入口

1. HBuilderX 导入整个 `yu-island-app`（含 `package.json`），从这个源码工程运行到手机。
2. 不单独导入 `src`，也不把 `dist/dev/app`、`dist/dev/app-plus` 或发布产物作为另一个工程运行。根配置会拒绝 HX 内置编译器入口，避免再次混用模块。
3. HX 已在编译运行时，不再另开 `npm run dev:app` 监听同一份源码；编辑保存交给 HX 同步到基座。
4. 切换回源码运行时先停止产物工程的运行，再重新运行源码工程。若仍加载旧资源，使用 HX 清理运行缓存后完整重跑；不默认卸载基座或清空业务数据。

当前项目编译器对应 **HBuilderX 5.34**，所有显式声明的 `@dcloudio/uni-*` 和 `@dcloudio/vite-plugin-uni` 精确锁定为 `3.0.0-5030420261029001`。运行时会检查 HX 与项目的编译器版本是否匹配；HX 安装目录名可能保留旧版本，实际版本以 HX 自身为准。不要根据 HX 内置 npm 包可能滞后的 alpha 标签单独降级项目依赖。

以 375px 逻辑宽为标注基准，按 750rpx 基准实现尺寸。Tailwind 的 `1rem` 对应 `32rpx`：小程序生成 rpx，App/H5 保留 rem，由 uni-app 根据屏宽计算根字号。不手动改根字号，也不重复换算单位。仅预计算固定的 `--spacing`，不会冻结明暗配色。

| 写法         | 对应尺寸        | 在 375px 宽屏幕上的大小 |
| ------------ | --------------- | ----------------------- |
| `p-4`        | 四边内距 32rpx  | 16px                    |
| `gap-2`      | 间距 16rpx      | 8px                     |
| `w-40`       | 宽度 320rpx     | 160px                   |
| `text-sm`    | 字号 28rpx      | 14px                    |
| `w-[200rpx]` | 精确宽度 200rpx | 100px                   |

布局优先用标准刻度，特殊尺寸写完整类名，例如 `w-[200rpx]`；不要拼接动态类名。需要固定像素的边框可写 `border-[1px]`。TDesign 控件使用编号样式时，按样式说明选择属性，避免另传 `size` 绕开编号映射。

这套规则针对 `.vue` 的普通 App WebView；`nvue`、`uvue` 不套用同一套 CSS 能力假设。

## 底部栏图标：用 TDesign 的，但不走 `t-icon`

四个 tab 使用 TDesign 官方 `home` / `edit` / `mail` / `user`。普通和选中态复用线框路径，选中时换成品牌色。颜色统一从 tokens.css 读取，脚本生成明暗各两态共 16 张底栏位图，另有 8 张页面图标位图。

**为什么不直接在 tabBar 里写 `<t-icon>`**：原生 tabBar 只认位图（`iconPath` / `selectedIconPath`），不认 SVG 也不认字体图标。要用组件就得换成自定义 tabBar —— 每个 tab 页都要挂一次、切页会闪，性能和维护成本都划不来。所以 `scripts/gen-tabbar-icons.mjs` 把官方 path 栅格化成 81×81 位图，**形状仍是 TDesign 的**，行为还是原生 tabBar。

生成方式是本地 Chrome headless 渲染 SVG 后截图，描边抗锯齿和 mask 挖空（房子的门洞、信封折线、人形头肩间隙）都交给浏览器算，手写路径填充极易在拐角多出尖刺。换图标或改色：

```bash
node scripts/gen-tabbar-icons.mjs        # 重新生成 16 张底栏 + 8 张页面图标 PNG（内联官方 path，不依赖网络）
```

生成器只依赖本机装了 Chrome / Edge；装在别处时用 `CHROME_PATH` 指过去。

设计师出了新图要覆盖，直接替换 `src/static/tabbar/` 下的同名 PNG 即可，`pages.json` 不用动。

## 消息角标

当前暂不实现。未读数据与原生角标同步，待消息模块开发时统一接入。

## 版本约束（踩过的坑，别改）

- **Vue 必须锁 3.4.21**。升到 3.5.x 后 H5 运行时报 `Cannot assign to read only property '_'`，整页白屏；小程序构建报 `normalizeCssVarValue is not exported`。uni 的运行时（`uni-h5-vue`）还是 3.4.21 底座，版本必须对齐。
- **`@vue/shared` 必须显式写在 devDependencies**。uni-cli-shared 的 alias 里有 `require.resolve('@vue/shared')`，顶层没有这个包会直接崩。版本同样锁 3.4.21。
- **Pinia 锁 2.1.7**。2.2.x 起 peer 要求 Vue ^3.5.11，会和上面的锁定打架。
- **不要注册 `@tailwindcss/vite` 或 tailwindcss 的 postcss 插件**。Tailwind 的编译由 `weapp-tailwindcss` 接管，重复注册会导致小程序端产物重复、类名不转义。
- **Tailwind 样式只引入 `tailwindcss/theme.css` 和 `tailwindcss/utilities.css`**，不引入 Preflight 全局重置。`weapp-tailwindcss` 仅作为构建插件负责小程序适配。
- **只有装了 `@dcloudio/uni-mp-weixin` 才能构建小程序**，缺它编译会回退到原生 `vue` 并报 `isInSSRComponentSetup is not exported`。

## 小程序端已知限制

- `t-icon` 的字体走 CDN（`tdesign.gtimg.com`），真机上线前要下载字体到 `src/static` 并改成本地 `@font-face`，否则图标空白。
- 不要用 `space-y-*` / `divide-*` / `*:` 变体（子选择器在小程序失效），用 `flex flex-col gap-*` 代替。
- 动态拼接类名扫不到，必须写完整类名映射表。

## 规范

改代码前先读 [AGENTS.md](AGENTS.md)。`.workbuddy/` 和 `docs/` 不跟踪；提交前执行 `npm run type-check && npm run lint`。

commit message 走 Conventional Commits：`feat(scope): 中文描述`，type 限定 `feat/fix/docs/style/refactor/perf/test/build/ci/chore/revert/types`。
