# Fay 3D 数字人网站

基于 [Fay 数字人框架](https://github.com/xszyou/Fay) 与 UE5 运行包（Fay 5.6）的课程设计项目：
为 3D 数字人做一套新的展示/交互网站，让它能在网页里被看到并对话。

## 目录结构

```
.
├── frontend/    # 前端：介绍站（新 UI）+ 对话控制台（3D 播放器 + 对话）
├── backend/     # 后端：业务网关 + Fay 适配层 + 媒体流服务
├── docs/        # （后续）接口契约、部署文档
└── README.md
```

## 技术选型（建议，按课程线沿用）

| 端 | 技术 |
| --- | --- |
| 前端 | React 19 + Vite + TypeScript + antd 6 + TanStack Query（沿用 P0–P4 工程） |
| 后端 | FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic（沿用 06 系列分层） |
| 数字人 | Fay（REST/WS 接口） + UE5 运行包（黑盒，抓流进网页） |

## 团队分工（4 人：2 前端 + 2 后端）

| 角色 | 职责 |
| --- | --- |
| FE1 | 介绍站/品牌站：新 UI 设计落地、响应式、动效、可访问性 |
| FE2 | 对话控制台：3D 播放器、输入区（文字/语音）、流式字幕、状态机、断线重连 |
| BE1 | 业务网关：账号/会话、对话编排、历史记录、限流、SSE/WS 推送、OpenAPI 契约 |
| BE2 | Fay 适配 + 媒体层：Fay API 适配、数字人驱动、抓流管线、健康检查、GPU 主机运维 |

## 重要约束

- 运行包 `Fay5.6运行包.zip` 约 1.4 GB，**不得提交进仓库**（已在 `.gitignore` 排除）。
- `.env`、密钥、数据库密码一律不进仓库。
- `main` 分支保持可运行，通过 Pull Request 合入；提交信息遵循 Conventional Commits。
