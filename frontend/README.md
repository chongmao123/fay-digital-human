# frontend — 前端

网站前端代码（琥珀AI数字人 3D 数字人系统）。

建议技术栈：React 19 + Vite + TypeScript + antd 6 + TanStack Query（内置 Three.js 3D 渲染底座与 ECharts 数据看板）。

约定：

* `src/pages` 放页面，`src/components` 放通用组件，`src/api` 放请求层
* 后端接口统一走 `/api/**`（开发期用 Vite 代理到后端端口）
* 不把密钥写进 `VITE_` 环境变量（会被打包进前端产物）

## 快速启动

```bash
pnpm install --frozen-lockfile
pnpm dev
```

- 没有 `.env` 时默认使用本地 Mock 数据。登录页可快速填充演示账号，问答和管理操作仅供演示。
- 对接真实后端时，复制 `.env.example` 为 `.env`，设置 `VITE_USE_MOCK=false`。将 `BACKEND_PROXY_TARGET` 设为 Fay 的 `http://127.0.0.1:5000` 或教师平台的 `http://127.0.0.1:8000`。切换前退出登录，修改后重启 Vite 并重新登录。
- 未选择保持登录时，会话仅保存在当前标签页。客户端偏好按账号保存。公共数字人在普通用户界面只读，写入权限还需服务端校验。

## 舞台与语音验收

1. 登录 3D 客户端，切换全身、半身和近景。进入全屏再退出，检查镜头与工作台状态。
2. 唤醒后立即点击“开始讲解”，收起菜单看字幕，结束讲解后连续发送两个问题。核对旧回复无法覆盖新回复，重新朗读不会再发起问答。
3. Mock 模式只尝试浏览器朗读。接入 Fay 时，在浏览器网络面板确认 `POST /api/client/tts` 返回可播放的音频，并在舞台标明“Edge 语音”时确认听到了所选音色。浏览器朗读和纯文字均属于回退。
4. 在 localhost 或 HTTPS 上点击麦克风，分别检查允许、拒绝和取消识别。浏览器不支持识别时可用文字输入。
5. Mock 模式选择“教育讲师·小珀”，唤醒后点击“介绍一下林知远老师”。展开教师卡，点击“继续提问”，进入全屏后补全“办公室在哪”并发送。林知远是虚构的演示人物。
6. 在工作台输入草稿，打开设置试听，再点“返回对话”。同一数字人的草稿和记录应保留，重新唤醒即可发送。确认清空后检查记录和草稿同时清除。刷新页面或退出账号也会丢弃本次对话。
7. 在全屏模式切换字幕，检查朗读是否继续。语音不可用时保留文字回答，直到本次显示结束或用户打断。

## 自动检查

```bash
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run test:e2e
pnpm run build
```

浏览器测试在本机使用 4175 和 4176 两个端口，分别运行 Mock 演示和由 Playwright 拦截接口的 HTTP 模式。Windows 默认使用已安装的 Edge，其他平台可先运行 `pnpm exec playwright install chromium`。截图写入 `test-results/`。测试无需后端，无法代替麦克风、在线合成或真实服务联调。

> 团队成员（UI 设计 / 前端业务 / 3D 语音对接 / 后端联调）请直接阅读 **[HANDOFF.md](./HANDOFF.md)** 获取模块分工与接口契约。

## 静态原型整合说明（2026-12-17）

本目录已整合同事提供的 React 框架，并把 `digital-human-web/` 静态原型的白拟物视觉与页面结构搬入框架。业务状态机、API 封装、权限与 Three.js 舞台均保留，未用静态 HTML 覆盖业务逻辑。

- 全局视觉：`src/styles/hupo-ui.css`（视觉变量与基础组件）、`src/styles/hupo-antd.css`（antd 白拟物皮肤）。
- 客户端新增页面：
  - `/client/resources`：资源列表；
  - `/client/resources/:type/:id`：视频 / 文档 / 3D 查看；
  - `/client/agents`：智能体；
  - `/client/settings`：设置页；
  - `/client/rules`：方案规则与提示语。
- 管理端新增 `/admin/digital-humans/new` 与 `/admin/digital-humans/:id/form`：静态稿里的 5 组数字人长表单。
- 用户端 `/workspace/*` 为同一套页面的路由别名，通过 `isAdmin` 切换「系统 / 用户」「公共 / 我的」。
- 数字人显示区由 Three.js 在浏览器渲染 Rocketbox 模型，加载失败时显示备用角色。WebGL 不可用时切换静态形象。

验证结果：`npm run typecheck`、`npm run lint`、`npm run build` 均通过；已用 Chrome 截图核对登录页、客户端主界面、资源页、设置页、管理端概览与数字人长表单。

## 已对接后端（2026-12-18）

以下为教师平台此前的联调记录，Fay 的语音与动作接口需另行验证。

- 登录：`admin / 123456`（管理员）、`teacher01 / 123456`（普通用户）
- 启动方式：后端 8000 端口 + `frontend/.env` 设置 `VITE_USE_MOCK=false` + `pnpm dev`
- 已验证：登录、用户/数字人/资产/知识库/资源/智能体/客户端版本列表与 CRUD、看板、客户端热更新与天气
- 对话：`/api/client/chat` 已接后端教师数据库（提问「介绍一下陈光喜老师」会返回数据库内容）

尚待接入的能力包括大文件上传、Excel 问答解析、PDF 页内预览和远程 3D 推流。
