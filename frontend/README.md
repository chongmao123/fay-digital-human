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
