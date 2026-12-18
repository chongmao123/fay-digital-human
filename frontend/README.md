# frontend — 前端

网站前端代码（琥珀AI数字人 3D 数字人系统）。

建议技术栈：React 19 + Vite + TypeScript + antd 6 + TanStack Query（内置 Three.js 3D 渲染底座与 ECharts 数据看板）。

约定：

* `src/pages` 放页面，`src/components` 放通用组件，`src/api` 放请求层
* 后端接口统一走 `/api/**`（开发期用 Vite 代理到后端端口）
* 不把密钥写进 `VITE_` 环境变量（会被打包进前端产物）

## 快速启动

```bash
pnpm install
pnpm dev
```

- 默认启用 `VITE_USE_MOCK=true` 本地联调模式，无需后端即可体验 3D 客户端与管理端全部流程。
- 对接真实后端时，复制 `.env.example` 为 `.env`，设置 `VITE_USE_MOCK=false` 及 `BACKEND_PROXY_TARGET=http://后端地址:端口`。
- 提交前检查：`pnpm run typecheck && pnpm run lint && pnpm run build`。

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
- 数字人显示区仍为占位契约：`data-dh-mount="ue5"`，前端不实现 UE5 / Fay 推流。

验证结果：`npm run typecheck`、`npm run lint`、`npm run build` 均通过；已用 Chrome 截图核对登录页、客户端主界面、资源页、设置页、管理端概览与数字人长表单。

## 已对接后端（2026-12-18）

后端已按 `src/types/*.ts` 与 `src/api/*.ts` 的契约实现全部 `/api/**` 接口（见 `backend/README.md`），本机已用真实模式走通：

- 登录：`admin / 123456`（管理员）、`teacher01 / 123456`（普通用户）
- 启动方式：后端 8000 端口 + `frontend/.env` 设置 `VITE_USE_MOCK=false` + `pnpm dev`
- 已验证：登录、用户/数字人/资产/知识库/资源/智能体/客户端版本列表与 CRUD、看板、客户端热更新与天气
- 对话：`/api/client/chat` 已接后端教师数据库（提问「介绍一下陈光喜老师」会返回数据库内容）

尚未真实接入：大文件上传（形象包/视频/3D 模型）、Excel 问答解析、PDF 预览、真实 3D 数字人推流（目前是 Three.js 占位底座）。
