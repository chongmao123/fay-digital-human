# frontend — 前端

网站前端代码。

建议技术栈：React 19 + Vite + TypeScript + antd 6 + TanStack Query。

约定：
- `src/pages` 放页面，`src/components` 放通用组件，`src/api` 放请求层
- 后端接口统一走 `/api/**`（开发期用 Vite 代理到后端端口）
- 不把密钥写进 `VITE_` 环境变量（会被打包进前端产物）
