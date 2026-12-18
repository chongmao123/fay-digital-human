"""MCP SSE 服务：让 Fay 数字人通过 MCP 协议调用教师数据库。

协议（SSE 传输）：
    GET  /mcp/sse                 建立事件流，服务端先发 event: endpoint
    POST /mcp/messages/?session_id=xxx  客户端发 JSON-RPC 请求
    服务端把响应通过上面那条 SSE 流推回去（event: message）

支持的方法：initialize / notifications/initialized / tools/list / tools/call / ping
"""

import asyncio
import json
import uuid
from typing import Any

from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse

from app.mcp.teacher_tools import TOOL_DEFS, call_tool

router = APIRouter(prefix="/mcp", tags=["mcp"])

# session_id -> 该会话的服务端事件队列
_SESSIONS: dict[str, asyncio.Queue[dict[str, Any]]] = {}

SERVER_INFO = {"name": "fay-teacher-db", "version": "1.0.0"}
DEFAULT_PROTOCOL = "2024-11-05"


@router.get("/sse", summary="MCP SSE 事件流")
async def sse_endpoint(request: Request) -> StreamingResponse:
    session_id = uuid.uuid4().hex
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    _SESSIONS[session_id] = queue

    async def event_stream():
        # 告诉客户端后续消息往哪个地址发（相对路径，客户端会按 SSE 地址拼接）
        yield f"event: endpoint\ndata: /mcp/messages/?session_id={session_id}\n\n"
        try:
            while True:
                message = await queue.get()
                yield f"event: message\ndata: {json.dumps(message, ensure_ascii=False)}\n\n"
        except asyncio.CancelledError:
            raise
        finally:
            _SESSIONS.pop(session_id, None)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/messages/", summary="MCP 消息入口（JSON-RPC 2.0）")
async def post_message(
    request: Request, session_id: str = Query(...)
) -> Response:
    queue = _SESSIONS.get(session_id)
    if queue is None:
        return JSONResponse(status_code=404, content={"error": "session not found"})

    try:
        payload = await request.json()
    except Exception:
        return JSONResponse(status_code=400, content={"error": "invalid JSON"})

    # 通知类消息没有 id（如 notifications/initialized），不需要回复
    if payload.get("id") is None:
        return Response(status_code=202)

    method = payload.get("method")
    params = payload.get("params") or {}

    try:
        if method == "initialize":
            result_ = {
                "protocolVersion": params.get("protocolVersion") or DEFAULT_PROTOCOL,
                "capabilities": {"tools": {}},
                "serverInfo": SERVER_INFO,
            }
        elif method == "tools/list":
            result_ = {"tools": TOOL_DEFS}
        elif method == "ping":
            result_ = {}
        elif method == "tools/call":
            tool_name = params.get("name")
            arguments = params.get("arguments") or {}
            try:
                text = await call_tool(str(tool_name), arguments)
                result_ = {
                    "content": [{"type": "text", "text": text}],
                    "isError": False,
                }
            except Exception as exc:  # 工具执行失败按 MCP 约定返回 isError
                result_ = {
                    "content": [{"type": "text", "text": f"工具执行失败：{exc}"}],
                    "isError": True,
                }
        else:
            raise ValueError(f"不支持的方法：{method}")

        await queue.put(
            {"jsonrpc": "2.0", "id": payload["id"], "result": result_}
        )
    except Exception as exc:
        await queue.put(
            {
                "jsonrpc": "2.0",
                "id": payload["id"],
                "error": {"code": -32603, "message": str(exc)},
            }
        )

    return Response(status_code=202)
