# backend — 教师数据库与 Fay 接入

后端包含两部分：

- `backend/fay/`：Fay 数字人框架（Flask 实现，当前实际使用）
- `backend/app/`、`main.py` 等：本项目自建的教师数据库服务（FastAPI），给前端管理端和数字人提供接口

外部教育知识库（EduGraph 教育知识图谱、教材/课标/知识点）的接入见 [KNOWLEDGE.md](./KNOWLEDGE.md)。

本项目自建的教师数据库服务同时暴露两类接口：

| 接口 | 用途 | 地址 |
| --- | --- | --- |
| REST `/api/teachers` | 前端管理端做教师信息的增删改查 | `http://127.0.0.1:8000/api/teachers` |
| MCP `/mcp/sse` | 数字人（Fay）对话时调用，从数据库取教师信息 | `http://127.0.0.1:8000/mcp/sse` |

## 目录结构

```
backend/
├── fay/          # Fay 数字人框架（Flask 实现，当前实际使用）
├── main.py                        # 应用入口
├── requirements.txt
├── .env.example                   # 复制为 .env 填数据库连接
├── app/
│   ├── core/            config.py / exceptions.py
│   ├── db/              base.py / engine.py（异步引擎 + 会话依赖）
│   ├── models/          teacher.py（教师表）
│   ├── schemas/         common.py（R / PageResult）/ teacher.py
│   ├── repositories/    teacher_repository.py
│   ├── services/        teacher_service.py
│   ├── api/routes/      health.py / teachers.py
│   ├── mcp/             teacher_tools.py（工具）/ sse_server.py（MCP SSE 服务）
│   └── data/teachers.json         # 初始教师数据（10 位）
├── scripts/seed_teachers.py       # 建表 + 导入教师数据（幂等）
├── db/create_database.sql         # 建库语句
└── tools/mcp_smoke.py             # REST + MCP 冒烟测试
```

## Fay 数字人框架（backend/fay/）

Fay 数字人框架源码位于 `backend/fay/`（Flask 实现，当前实际使用）。

### 技术栈说明

仓库早期约定的是 **FastAPI + SQLAlchemy 2.0 异步 + MySQL + Alembic**。

当前 `backend/fay/` 落地的是 **Fay 数字人框架**，实际技术栈与原约定不同：

| 项 | 原约定 | 实际实现（backend/fay/） |
| --- | --- | --- |
| Web 框架 | FastAPI | **Flask**（`gui/flask_server.py`） |
| ORM / 数据库 | SQLAlchemy + MySQL | **SQLite**（`core/content_db.py`、`memory/`） |
| 迁移 | Alembic | 无 |
| 实时通道 | — | **WebSocket**：`websockets` 库 |

分层结构沿用上游 Fay 框架自身的组织方式（`core/` → `llm/` → `tts/`、`asr/`），与原约定的 `api/routes → services → repositories → schemas` 不同。

### 接口约定

Fay 后端对外暴露三类接口，供 `frontend/` 接入：

| 类型 | 地址 | 说明 |
| --- | --- | --- |
| HTTP API | `http://127.0.0.1:5000` | 网页控制台、消息收发（`/api/send`、`/api/get-msg` 等） |
| WebSocket（网页） | `ws://127.0.0.1:10003` | 状态与消息实时推送 |
| WebSocket（数字人） | `ws://127.0.0.1:10002` | UE5 数字人客户端接入，连接地址在关卡蓝图中配置 |

> 三个端口默认只监听 `0.0.0.0`，跨机访问需放行防火墙或使用内网穿透。

### 密钥配置

密钥只放本地配置文件（已忽略），仓库里只留模板：

- 复制 `backend/fay/system.conf.example` 为 `backend/fay/system.conf`
- 在 `system.conf` 的 `[key]` 段填写：
  - `gpt_api_key` / `gpt_base_url` / `gpt_model_engine` — LLM（OpenAI 兼容接口，如 DeepSeek、商汤日日新）
  - `tts_module` — 语音合成，`edge` 为免费方案（微软 Edge TTS，无需密钥）
  - `asr_mode` — 语音识别，`funasr` 为本地方案（需另起 `SenseVoice` 服务，监听 10197）

`.env` 同样只保留 `.env.example` 模板。

## 启动

```bat
cd backend
python -m pip install -r requirements.txt
copy .env.example .env            :: 改 DATABASE_URL 的密码
mysql -uroot -p < db/create_database.sql
python scripts/seed_teachers.py  :: 建 teacher 表并导入 10 位教师
python -m uvicorn main:app --reload --port 8000
```

- 文档：http://127.0.0.1:8000/docs
- 健康检查：http://127.0.0.1:8000/api/health

## REST 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/teachers` | 分页查询：`keyword`（姓名/职称/研究方向）、`title`、`page`、`page_size` |
| GET | `/api/teachers/{id}` | 教师详情 |
| POST | `/api/teachers` | 新增教师 |
| PUT | `/api/teachers/{id}` | 修改教师（部分更新） |
| DELETE | `/api/teachers/{id}` | 删除教师 |

响应统一为 `{code, message, data}`，`code=0` 成功。

## 数据库

- 库名：`fay_digital_human`（MySQL，utf8mb4）
- 表：`teacher`（`id / name / en_name / title / email / room / photo / summary / post / experiences / research / sort_no / enabled`）
- 初始数据来自 `app/data/teachers.json`（10 位教师：姓名、英文名、职称、邮箱、办公室、经历、研究方向）

## 让数字人从数据库取数（Fay 配置）

Fay 支持 MCP（SSE 传输）把外部服务注册成工具，本后端已内置 `/mcp/sse`。

1. 先启动本后端（8000 端口）。
2. 打开 Fay 的 **MCP 管理页面**（默认 `http://127.0.0.1:5010/Page3`）。
3. 点击 **添加 MCP 服务器**：
   - 服务器名称：`教师数据库`
   - 传输方式：选 **SSE**
   - 地址（ip 字段）：`http://127.0.0.1:8000/mcp/sse`
   - Key：留空
4. 保存后点击 **连接**，状态变为在线，会列出三个工具：
   - `search_teachers`：按关键词检索教师（姓名/职称/研究方向），返回摘要
   - `get_teacher`：按姓名查某位教师的完整信息
   - `list_teachers`：列出全部教师
5. 二选一（推荐同时配置）：
   - **让大模型按需调用**：保持工具启用即可，用户问「陈光喜老师的研究方向是什么」时 LLM 会自行调用 `get_teacher`；
   - **预启动（每次对话前自动检索）**：在工具列表里给 `search_teachers` 配置预启动，参数
     `{"query": "{{question}}", "limit": 5}`，检索结果会注入系统提示词，数字人回答更稳。

之后对数字人提问，例如：

- 「介绍一下陈光喜老师」→ `get_teacher(name="陈光喜")`
- 「学院有哪些教授」→ `search_teachers(query="Professor")`
- 「哪位老师研究人工智能」→ `search_teachers(query="人工智能")`

## 对接前端（真实模式，VITE_USE_MOCK=false）

前端「琥珀AI数字人」的请求层统一走 `/api/**`，真实模式下需要本后端在 8000 端口运行：

1. 启动后端：`python -m uvicorn main:app --port 8000`
2. `frontend/.env`：
   ```env
   VITE_APP_TITLE=琥珀AI数字人
   VITE_USE_MOCK=false
   BACKEND_PROXY_TARGET=http://127.0.0.1:8000
   ```
3. `cd frontend && pnpm install && pnpm dev` → 打开 http://localhost:5173

演示账号：`admin / 123456`（管理员）、`teacher01 / 123456`（普通用户）。

平台接口（全部返回裸 JSON，与 `frontend/src/types/*.ts` 对齐）：

| 模块 | 路径 |
| --- | --- |
| 鉴权 | `POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout` |
| 用户 | `GET/POST /api/users`、`PUT/DELETE /api/users/{id}`、`PATCH /api/users/{id}/status` |
| 数字人 | `GET/POST /api/digital-humans`、`PUT/DELETE /api/digital-humans/{id}`、`PATCH /api/digital-humans/{id}/status` |
| 资产 | `/api/avatars`、`/api/backgrounds`、`/api/voices`（同数字人：列表/新增/改/删/状态） |
| 知识库 | `/api/knowledge-bases`（同上的 CRUD/状态）、`/api/knowledge-bases/{id}/files`、`/api/knowledge-bases/{id}/qa`、`POST /api/knowledge-bases/{id}/qa/batch-delete` |
| 资源 | `/api/resources`（同上的 CRUD/状态） |
| 智能体 | `/api/agents`（同上的 CRUD/状态） |
| 客户端版本 | `/api/client-versions`（列表/新增/改/删） |
| 看板 | `GET /api/dashboard/admin/overview`、`/api/dashboard/usage-trend`、`/api/dashboard/admin/models`、`/api/dashboard/admin/storage`、`/api/dashboard/user/workbench` |
| 客户端运行时 | `GET /api/client/hot-update`、`GET /api/client/weather`、`POST /api/client/chat` |

数据存储：`app/data/store.json`（从开发前端的 `mockData.ts` 导出，增删改实时落盘；用户密码以 SHA-256 存储）。
`/api/client/chat` 先匹配数字人绑定的问答知识库（`qaPairs`），再检索教师数据库 `teacher` 表（与 MCP 共用同一套中文关键词映射），返回 `{replyText, matchedResources, source}`，`replyText` 限制 200 字。

教师原始资料为英文，`app/data/teacher_zh.json` 补充了中文职称/研究方向/办公室/简介（由 `app/core/teacher_profiles.py` 读取，MCP 工具也会用到）：
- 问「邮箱 / 办公室 / 研究方向 / 职务」会按意图只回答对应信息；
- 问「介绍一下某老师」会返回完整中文简介；
- 问「有哪些教授 / 谁研究人工智能」会按职称过滤并列出名单，超 200 字时在分号处截断并加「等」。

> 当前对话回复由后端按教师数据库内容组织（规则/模板），尚未接入大模型。接入 Fay 或 OpenAI 兼容的 LLM 后，可改为「检索 → LLM 生成回答」。

## 冒烟测试

服务启动后：

```bat
python tools\mcp_smoke.py
```

会依次验证 REST 增删改查、MCP SSE 握手、`tools/list`、`tools/call`。

平台接口（给前端真实模式）：
```bat
python tools\platform_smoke.py
```
验证登录、各模块列表与 CRUD、看板、客户端运行时，以及「对话 → 教师数据库」链路。
