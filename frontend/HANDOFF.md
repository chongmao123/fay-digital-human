# 琥珀AI数字人（3D数字人）前端团队交接文档（HANDOFF）

本文档面向参与本项目的 **UI 设计师、前端业务开发、3D/语音算法对接同学、后端开发同学**，说明前端框架的目录结构、分工修改边界、接口契约与开发红线。

---

## 1. 快速启动与本地联调

### 环境要求
- Node.js >= 20（当前工程验证版本：v26.13.1）
- pnpm >= 10（仓库包含 `pnpm-workspace.yaml`，已配置 `onlyBuiltDependencies: [esbuild]`）

### 启动步骤
```bash
# 1. 进入 frontend 目录后安装依赖
pnpm install --frozen-lockfile

# 2. 启动开发服务器（默认地址 http://localhost:5173）
pnpm dev
```

### Mock 演示与真实后端切换
- 默认配置下（`VITE_USE_MOCK !== 'false'`），项目处于**本地 Mock 联调模式**，登录页提供「管理员 / 普通用户工作台 / 3D客户端演示」快捷填充按钮，可不依赖后端直接走通完整交互。
- 接入真实后端时，复制 `.env.example` 为 `.env`：
  ```env
  VITE_APP_TITLE=琥珀AI数字人
  VITE_USE_MOCK=false
  BACKEND_PROXY_TARGET=http://127.0.0.1:8000
  ```
  > **安全红线**：`BACKEND_PROXY_TARGET` 仅在 Node 侧 `vite.config.ts` 代理中使用，**严禁将任何密钥或敏感地址写进 `VITE_` 开头的环境变量**（`VITE_` 变量会被打包进前端静态产物）。

---

## 2. 项目目录与路由总览

### 核心目录约定
- `src/pages/`：页面层
  - `src/pages/LoginPage.tsx`：统一单点登录页（客户端 + 管理端共用入口，支持 30 天免登录）
  - `src/pages/client/`：3D 客户端页面（加载热更新页、交互主界面）
  - `src/pages/admin/`：后台管理端页面（管理员与普通用户通过 `isAdmin` 共用组件）
- `src/components/`：通用组件
  - `DigitalHumanStage3D.tsx`：Three.js 3D 数字人渲染舞台底座
  - `AdminLayout.tsx`：管理端侧边栏布局（按 RBAC 权限动态生成菜单）
  - `EChartBox.tsx`：ECharts 响应式图表容器
  - `src/components/client/`：客户端悬浮业务组件（日期天气、设置弹窗、对话/资源/智能体面板）
- `src/api/`：统一请求层（所有接口走 `/api/**`，由 Vite 代理转发）
- `src/hooks/`：状态机与业务 Hooks（如 `useDigitalHumanDialogue.ts`）
- `src/contexts/`：鉴权与二级权限上下文（`AuthContext.tsx`）
- `src/types/`：TypeScript 领域模型定义
- `src/utils/`：业务规则工具（错误码映射、TTS 标点分段、语音指令解析、本地存储）

### 路由表（`src/router/AppRouter.tsx`）
| 路由路径 | 页面组件 | 权限要求 |
| :--- | :--- | :--- |
| `/login` | `LoginPage` | 公开 |
| `/client/loading` | `ClientLoadingPage` | 已登录 |
| `/client` | `ClientHomePage` | 已登录 |
| `/admin` | `DashboardPage` | 已登录（管理员显示数据概览，用户显示个人工作台） |
| `/admin/users` | `UserManagementPage` | 仅管理员 |
| `/admin/digital-humans` | `DigitalHumanManagementPage` | `digital_human` |
| `/admin/avatars` | `AssetLibraryPage` (`kind="avatar"`) | `avatar` |
| `/admin/backgrounds` | `AssetLibraryPage` (`kind="background"`) | `background` |
| `/admin/voices` | `VoiceManagementPage` | `voice` |
| `/admin/knowledge/doc` | `KnowledgeManagementPage` (`kbType="doc"`) | `knowledge_doc` |
| `/admin/knowledge/qa` | `KnowledgeManagementPage` (`kbType="qa"`) | `knowledge_qa` |
| `/admin/resources/video` | `ResourceManagementPage` (`resourceType="video"`) | `resource_video` |
| `/admin/resources/doc` | `ResourceManagementPage` (`resourceType="doc"`) | `resource_doc` |
| `/admin/resources/model3d` | `ResourceManagementPage` (`resourceType="model3d"`) | `resource_3d` |
| `/admin/agents` | `AgentManagementPage` | `agent` |
| `/admin/client-versions` | `ClientVersionPage` | 仅管理员 |

---

## 3. 团队成员分工交接指南

### 角色 A：UI / 视觉设计 & 页面美化同学
**主要修改文件：**
- **全局主题与基础样式**：`src/App.tsx`（Ant Design `ConfigProvider` 的 `theme.token`）与 `src/index.css`
- **3D 客户端界面视觉**：
  - `src/pages/client/ClientLoadingPage.tsx`（版本检查与舞台过渡）
  - `src/pages/client/ClientHomePage.tsx`（工作台布局与模块切换）
  - `src/components/client/ClientStage.tsx`（镜头、全屏、语音状态、字幕和重试）
  - `src/components/client/DateWeatherWidget.tsx`（左上角日期与天气 UI）
  - `src/components/client/DialoguePanel.tsx` / `ResourceShowcasePanel.tsx` / `AgentShowcasePanel.tsx`
  - `src/components/client/ClientSettingsModal.tsx`
- **管理端与登录页**：`src/pages/LoginPage.tsx`、`src/components/AdminLayout.tsx`、`src/pages/admin/DashboardPage.tsx`

**注意事项：**
- 调整布局或组件样式时，请勿删除条件渲染逻辑（例如 `menuCollapsed && settings.showSubtitles` 字幕显示规则、`weather` 离线隐藏规则）。

---

### 角色 B：前端业务开发同学
**已内置的核心业务规则（补全细节时请保持兼容）：**
- **对话与讲解状态机**（`src/hooks/useDigitalHumanDialogue.ts`）：
  - 聆听超时 `30s` 自动回待机；思考超时 `60s` 强制回聆听。
  - 上下文最多保留 `3` 轮（`6` 条消息），聊天记录最多保留 `100` 条。
  - 切换路由时仅在当前登录会话的内存中保留同一数字人的消息、草稿和上下文。返回舞台进入待机，不自动恢复录音或播报。
  - 教师平台的单人知识库回答可按姓名尝试查询 `GET /api/teachers?keyword=姓名`。只有完整结果中唯一启用且姓名一致的记录才会生成教师卡。无法匹配或缺少接口时保留原回答。Mock 卡片标有“虚构示例”。
  - 待机 `3` 分钟未唤醒或进入讲解模式时清空上下文并追加「当前对话已结束」。
  - 讲解模式仅在聆听状态下且内容**完全匹配**触发词时进入；若触发词与唤醒词重复，优先执行唤醒。
- **管理端双角色共用**（`src/pages/admin/*`）：
  - 管理员与普通用户共用同一套页面组件，通过 `useAuth().isAdmin` 自动切换「系统/用户」与「公共/我的」页签、禁用状态可见性及编辑权限。
  - **待扩展的典型业务点**：大文件分片上传（形象包最大 4GB、视频/3D模型最大 500MB）、视频第一帧自动截屏预览、Excel 问答模板真实解析（如接入 `xlsx` 库）、PDF 在线翻页渲染（如接入 `pdfjs-dist`）。

---

### 角色 C：3D 渲染 & 语音算法对接同学
- **3D 数字人模型接入**（`src/components/DigitalHumanStage3D.tsx`）：
  - 通过 `rocketbox-threejs` 加载 `public/avatars/rocketbox/` 下的模型和动作库。当前写实角色共用一套模型。镜头取景与服饰调色在 `src/components/stagePortrait.ts`。
  - 使用 Fay 返回的 `drive` 驱动口型与表情。缺少时间轴时根据文本估算口型。模型或动作加载失败时启用程序化角色，WebGL 不可用时主舞台显示静态形象。
- **语音输入和播报**
  - `src/hooks/useVoiceInput.ts` 负责浏览器单句识别与主动取消。`DialogueComposer` 共用于工作台和全屏，识别开始后通过 Web Audio 绘制音量波形，识别结束时释放音频流。临时识别结果仅预览。
  - `src/hooks/useSpeechPlayback.ts` 负责语音分段、播放、字幕和口型计时。真实模式优先请求 Fay 的 `POST /api/client/tts`，不可用时尝试浏览器朗读，仍失败则显示文字。Mock 模式直接尝试浏览器朗读。
  - `src/hooks/useDigitalHumanDialogue.ts` 管理单轮问答和讲解循环。切换模块、用户打断或发送新问题时撤销旧请求和播报。

---

### 角色 D：后端开发同学（接口契约对齐）
所有接口统一以 `/api` 为前缀（`src/api/http.ts`），请求/响应数据结构严格对应 `src/types/*.ts`：

| 模块 | 请求文件 | 接口路径清单 |
| :--- | :--- | :--- |
| 鉴权与用户 | `src/api/auth.ts` | `POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`GET/POST /api/users`、`PUT/DELETE /api/users/:id`、`PATCH /api/users/:id/status` |
| 数字人配置 | `src/api/digitalHuman.ts` | `GET/POST /api/digital-humans`、`PUT/DELETE /api/digital-humans/:id`、`PATCH /api/digital-humans/:id/status` |
| 形象/背景/声音 | `src/api/assets.ts` | `/api/avatars`、`/api/backgrounds`、`/api/voices`（均含 `GET/POST`、`PUT/DELETE /:id`、`PATCH /:id/status`） |
| 知识库管理 | `src/api/knowledge.ts` | `/api/knowledge-bases`（含 `/:id`、`/:id/status`）、`GET/POST /api/knowledge-bases/:id/files`、`GET/POST /api/knowledge-bases/:id/qa`、`POST /api/knowledge-bases/:id/qa/batch-delete` |
| 资源管理 | `src/api/resources.ts` | `GET/POST /api/resources`、`PUT/DELETE /api/resources/:id`、`PATCH /api/resources/:id/status` |
| 智能体/热更新 | `src/api/agents.ts` | `/api/agents`（含 `/:id`、`/:id/status`）、`GET/POST /api/client-versions`、`PUT/DELETE /api/client-versions/:id` |
| 数据看板 | `src/api/dashboard.ts` | `GET /api/dashboard/admin/overview`、`GET /api/dashboard/usage-trend`、`GET /api/dashboard/admin/models`、`GET /api/dashboard/admin/storage`、`GET /api/dashboard/user/workbench` |
| 客户端运行时 | `src/api/clientRuntime.ts` | `GET /api/client/hot-update`、`GET /api/client/weather`、`POST /api/client/chat` |

**HTTP 错误码规范（`src/utils/errorMessages.ts`）：**
- `400` → 请求格式错误
- `401` → 未授权
- `403` → 拒绝访问
- `404` → 接口不存在
- `500` → 服务器内部错误
- 超时/无响应 → 服务器超时或未响应

---

## 4. 协作开发规范与提交检查

1. **请求收口**：页面与组件中禁止直接 `import axios`，所有接口调用必须封装在 `src/api/` 并配合 TanStack Query 使用。
2. **分支规范**：建议按职责切分分支（如 `feat/ui-design`、`feat/3d-engine`、`feat/api-integration`），合并进 `main` 前对齐 `src/types/` 字段定义。
3. **提交前必跑检查**：
   ```bash
   pnpm run typecheck && pnpm run lint && pnpm run build
   ```
   确保 TypeScript、ESLint 与 Vite 生产构建均为 **0 错误** 后再提交 PR。
