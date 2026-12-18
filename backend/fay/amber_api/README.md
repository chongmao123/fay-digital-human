# amber_api — 前端契约兼容层

把 `frontend/src/api/*` 需要的 REST 接口挂到 Fay 后端原有的 5000 端口，使前端可以设置 `VITE_USE_MOCK=false` 直连真实后端，无需另起服务。

## 启用

无需额外操作：`gui/flask_server.py` 启动时会自动调用 `register_amber_api(__app)`。兼容层注册失败只打印告警，不影响 Fay 原有接口。

前端切换（`frontend/.env`）：

```env
VITE_USE_MOCK=false
BACKEND_PROXY_TARGET=http://127.0.0.1:5000
```

然后 `pnpm dev`，浏览器打开 `http://localhost:5173`。

## 演示账号

种子数据（首次启动时写入 `amber_api.db`）与登录页快捷填充按钮一致：

| 账号 | 口令 | 角色 |
| --- | --- | --- |
| `admin` | `123456` | 管理员 |
| `teacher01` | `123456` | 普通用户 |

口令用 scrypt 加盐存储。**真实部署前请通过用户管理界面修改演示账号口令。**

## 接口分组

- `/api/auth/*`、`/api/users*`：登录、会话、用户 CRUD（管理员权限）
- `/api/digital-humans`、`/api/avatars`、`/api/backgrounds`、`/api/voices`：通用 CRUD
- `/api/knowledge-bases`（含 `/files`、`/qa`、`/qa/batch-delete`）、`/api/resources`、`/api/agents`、`/api/client-versions`
- `/api/dashboard/*`：概览、趋势、模型运行、存储、用户工作台
- `/api/client/*`：热更新、天气、对话

对话接口 `/api/client/chat` 先检索数字人关联问答库，未命中则调用 Fay 自带的 `/api/send/v1/chat/completions`（`model=llm`，使用 `system.conf` 里的商汤模型）。回复按前端约定截断到 200 字，并按关键词关联资源。

## 测试

```powershell
$py = 'E:\DSH\3D数字人开发\fay\.venv\Scripts\python.exe'
cd 'E:\DSH\3D数字人开发\fay\backend\fay'
& $py -m unittest discover -s amber_api/tests -p 'test_*.py'
```

33 项测试覆盖鉴权、CRUD、子资源、看板、对话桥接与错误码。

## 已知限制（shortcut）

- 登录限流用单进程内存计数器；多实例部署需换成 Redis 等共享存储。
- 天气、存储用量、模型运行统计是占位数据；接真实数据源时替换对应路由。
- 数据存于 SQLite `amber_api.db`，已加入 `.gitignore`；文件/媒体上传未实现，仅存 URL 字段。
- 真实 Fay 主服务若缺少 `test/ovr_lipsync` 可选组件（被 `.gitignore` 排除），启动会在导入 `test_olipsync` 时失败——这是既有环境问题，与本兼容层无关。
