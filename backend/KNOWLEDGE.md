# 外部知识库：EduGraph 教育知识图谱

为数字人补充「课程 / 教材 / 课标 / 知识点」类教学知识。

## 来源

- 仓库：<https://github.com/OpenRaiser/EduGraph>（v0.34.0，2026-12）
- 许可：代码 **Apache-2.0**，公开数据 **CC BY-SA 4.0**
- 内容（来自 README）：面向中国小初高大课程体系，18 学科 · 9,242 知识点 · 6,674 条先修关系 · 5,631 条课标/大纲 · 20,215 条讲解 · 11,099 道例题 · 2,067 册多版本教材目录
- 姊妹项目：<https://github.com/OpenRaiser/HigherEduGraph>（本硕博，10 学科，3,673 个概念，Apache-2.0 / CC BY-SA 4.0）

## 位置（已随仓库提交）

`backend/knowledge/EduGraph/`：上游 EduGraph v0.34.0 的完整源码与数据（约 59 MB，零 npm 依赖，要求 Node >= 20.11），逐文件收纳并保留其 `LICENSE` / `LICENSE-DATA` / `CITATION.cff`。

如需更新，可重新从上游获取：

```bash
git clone --depth 1 https://github.com/OpenRaiser/EduGraph.git knowledge/EduGraph
```

> 数据许可为 CC BY-SA 4.0：二次分发请保留 `LICENSE-DATA` 与来源署名。

## 接入 Fay（MCP）

仓库的 `backend/fay/faymcp/data/mcp_servers.json` 中已添加两条（`autostart: true`）：

| id | 名称 | 传输 | 配置 |
| --- | --- | --- | --- |
| 7 | 教师数据库 | SSE | `http://127.0.0.1:8000/mcp/sse` |
| 8 | EduGraph教育知识图谱 | STDIO | `node scripts/mcp.mjs`，工作目录 `../knowledge/EduGraph` |

注意：

- `command` 写的是 `node`，要求**启动 Fay 的环境里 node 在 PATH 中**（跑前端本来就需要 Node.js）；`cwd` 是相对 Fay 启动目录（`backend/fay`）的路径。如果 node 不在 PATH，把 `command` 改成 node.exe 的完整路径即可。
- 也可以在 Fay 的「MCP 管理」页面手动添加或修改（传输方式选 STDIO，启动命令填 node，启动参数填 `scripts/mcp.mjs`，工作目录填 EduGraph 的绝对路径）。
- 前提：先按 `backend/README.md` 启动 FastAPI 后端（8000 端口），教师数据库 MCP 才在线。

Fay 连上后会列出 9 个工具：

- `edugraph_search`：按关键词/学科/年级/出版社检索知识点
- `edugraph_resources`：取某个知识点的讲解、例题、教材章节等资源
- `edugraph_learning_path`：知识点先修/后继路径
- `edugraph_diagnose_gaps`：上游缺口诊断
- `edugraph_search_standards`：检索课标原文
- `edugraph_standard_progression`：跨学段课标进阶
- `edugraph_check_scope`：判断是否超纲
- `edugraph_evaluate_tutor`：教学讲解评估
- `edugraph_simulate_student`：模拟学生

> 已实测：用 Fay 自带的 MCP 客户端（Python `mcp` 包，stdio）连接成功，`tools/list` 返回上述 9 个工具，`edugraph_search("一元一次方程")` 能返回知识点、课标与讲解；在 Fay 的 MCP 页面中两个服务器均显示在线，通过 Fay 的 `/api/mcp/servers/8/call` 调用成功。

## 可以问的问题示例

- 「一元一次方程在 2022 课标里是怎么要求的？」
- 「初二学生学勾股定理之前，需要先掌握哪些知识？」
- 「人教版和北师大版初中数学的方程章节怎么对应？」

## 其他公开学习数据（备选，暂未接入）

| 项目 | 说明 | 许可/注意 |
| --- | --- | --- |
| [K12-KGraph](https://github.com/haolpku/K12-KGraph) | NeurIPS 2026；10,685 节点、23,278 边；数据集在 HuggingFace | CC BY-NC-SA 4.0（非商用） |
| [HigherEduGraph](https://github.com/OpenRaiser/HigherEduGraph) | 高等教育知识图谱（本硕博，10 学科） | Apache-2.0 + CC BY-SA 4.0 |
| [ChinaTextbook](https://github.com/TapXWorld/ChinaTextbook) | 小初高/大学 PDF 教材合集（约 43 GB） | 无明确许可证，教材版权归出版社，慎用 |
| [国家中小学智慧教育平台](https://basic.smartedu.cn/tchMaterial) | 官方免费电子教材与课程教学资源 | 官方平台；批量下载/再分发需看平台条款 |

接入时应保留 EduGraph 的署名与许可证信息（数据 CC BY-SA 4.0 要求标注来源并同样许可）。
