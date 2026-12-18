# backend — 后端

后端服务代码。

## 目录结构

```
backend/
├── fay/          # Fay 数字人框架（Flask 实现，当前实际使用）
└── README.md
```

## 技术栈说明

仓库早期约定的是 **FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic**。

当前 `backend/fay/` 落地的是 **Fay 数字人框架**，实际技术栈与原约定不同：

| 项 | 原约定 | 实际实现（backend/fay/） |
| --- | --- | --- |
| Web 框架 | FastAPI | **Flask**（`gui/flask_server.py`） |
| ORM / 数据库 | SQLAlchemy + MySQL | **SQLite**（`core/content_db.py`、`memory/`） |
| 迁移 | Alembic | 无 |
| 实时通道 | — | **WebSocket**：`websockets` 库 |

分层结构沿用上游 Fay 框架自身的组织方式（`core/` → `llm/` → `tts/`、`asr/`），与原约定的 `api/routes → services → repositories → schemas` 不同。

## 接口约定

Fay 后端对外暴露三类接口，供 `frontend/` 接入：

| 类型 | 地址 | 说明 |
| --- | --- | --- |
| HTTP API | `http://127.0.0.1:5000` | 网页控制台、消息收发（`/api/send`、`/api/get-msg` 等） |
| WebSocket（网页） | `ws://127.0.0.1:10003` | 状态与消息实时推送 |
| WebSocket（数字人） | `ws://127.0.0.1:10002` | UE5 数字人客户端接入，连接地址在关卡蓝图中配置 |

> 三个端口默认只监听 `0.0.0.0`，跨机访问需放行防火墙或使用内网穿透。

## 密钥配置

密钥只放本地配置文件（已忽略），仓库里只留模板：

- 复制 `backend/fay/system.conf.example` 为 `backend/fay/system.conf`
- 在 `system.conf` 的 `[key]` 段填写：
  - `gpt_api_key` / `gpt_base_url` / `gpt_model_engine` — LLM（OpenAI 兼容接口，如 DeepSeek、商汤日日新）
  - `tts_module` — 语音合成，`edge` 为免费方案（微软 Edge TTS，无需密钥）
  - `asr_mode` — 语音识别，`funasr` 为本地方案（需另起 `SenseVoice` 服务，监听 10197）

`.env` 同样只保留 `.env.example` 模板。
