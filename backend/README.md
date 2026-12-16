# backend — 后端

后端服务代码。

建议技术栈：FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic。

约定：
- 分层：`api/routes` → `services` → `repositories` → `schemas`
- 密钥只放 `.env`（已忽略），仓库里只留 `.env.example`
