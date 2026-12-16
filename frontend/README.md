# frontend — 前端

负责网站与对话控制台。

- `fe1`：介绍站/品牌站（新 UI、响应式、动效）
- `fe2`：对话控制台（3D 播放器、文字/语音输入、流式字幕、断线重连）

建议技术栈：React 19 + Vite + TypeScript + antd 6 + TanStack Query。

约定：
- `src/pages` 放页面，`src/components` 放通用组件，`src/api` 放请求层
- 后端接口统一走 `/api/**`（开发期用 Vite 代理到后端端口）
- 不把密钥写进 `VITE_` 环境变量（会被打包进前端产物）
