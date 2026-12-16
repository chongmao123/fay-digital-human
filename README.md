# fay-digital-human

Fay 数字人网站课程设计项目。

## 目录结构

```
.
├── frontend/    # 前端
├── backend/     # 后端
└── README.md
```

## 技术选型

| 端 | 技术 |
| --- | --- |
| 前端 | React 19 + Vite + TypeScript + antd 6 + TanStack Query |
| 后端 | FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic |

## 约定

- `.env` 与各类密钥一律不进仓库，仓库里只留 `.env.example`。
- `main` 分支保持可运行，通过 Pull Request 合入；提交信息遵循 Conventional Commits。
