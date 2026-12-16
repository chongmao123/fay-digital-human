# backend — 后端

负责业务网关、Fay 适配与媒体流。

- `be1`：业务网关（会话、对话编排、历史、限流、SSE/WS、OpenAPI 契约）
- `be2`：Fay 适配 + 媒体层（Fay REST/WS 适配、数字人驱动、抓流管线、健康检查）

建议技术栈：FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic。

约定：
- 分层：`api/routes` → `services` → `repositories` → `schemas`
- 密钥只放 `.env`（已忽略），仓库里只留 `.env.example`
- 对浏览器的接口先由 `be1` 用 mock 跑通契约，`be2` 打通 Fay 后切换 provider
