"""冒烟测试：REST（教师库）+ MCP SSE（数字人取数链路）。

运行（在 backend 目录下，服务已启动）：
    .venv\\Scripts\\python.exe tools\\mcp_smoke.py
"""

import asyncio
import json

import httpx

BASE = "http://127.0.0.1:8000"


def show(title: str, payload) -> None:
    print("\n--- " + title + " ---")
    print(json.dumps(payload, ensure_ascii=False, indent=2)[:1600])


async def rest_checks(client: httpx.AsyncClient) -> None:
    r = await client.get(BASE + "/api/health")
    print("[REST] health:", r.status_code, r.json())

    r = await client.get(BASE + "/api/teachers", params={"keyword": "陈光喜"})
    data = r.json()
    print("[REST] 搜索 陈光喜:", r.status_code, "total=", data["data"]["total"])
    assert data["data"]["total"] == 1

    r = await client.get(BASE + "/api/teachers", params={"title": "Professor"})
    data = r.json()
    print("[REST] 职称 Professor:", r.status_code, "total=", data["data"]["total"])
    assert data["data"]["total"] == 5

    r = await client.get(BASE + "/api/teachers/1")
    data = r.json()
    print("[REST] 详情 id=1:", r.status_code, data["data"]["name"], data["data"]["title"])
    assert data["data"]["name"] == "陈光喜"

    r = await client.get(BASE + "/api/teachers/999999")
    data = r.json()
    print("[REST] 查不到:", r.status_code, data["code"], data["message"])
    assert data["code"] == 40400

    # 新增 → 修改 → 删除
    r = await client.post(
        BASE + "/api/teachers",
        json={"name": "测试教师", "title": "Lecturer", "email": "test@guet.edu.cn"},
    )
    new_id = r.json()["data"]["id"]
    print("[REST] 新增:", r.status_code, "id=", new_id)

    r = await client.put(BASE + f"/api/teachers/{new_id}", json={"room": "Room 101"})
    print("[REST] 修改:", r.status_code, r.json()["data"]["room"])

    r = await client.delete(BASE + f"/api/teachers/{new_id}")
    print("[REST] 删除:", r.status_code, r.json()["message"])


async def mcp_checks(client: httpx.AsyncClient) -> None:
    async with client.stream(
        "GET", BASE + "/mcp/sse", headers={"Accept": "text/event-stream"}
    ) as sse:
        print("\n[MCP] SSE status:", sse.status_code)
        lines = sse.aiter_lines()

        event = None
        endpoint = None
        async for line in lines:
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                if event == "endpoint":
                    endpoint = line[5:].strip()
                    break
        print("[MCP] endpoint:", endpoint)
        assert endpoint

        async def request(req_id: int, method: str, params: dict | None = None):
            body = {"jsonrpc": "2.0", "id": req_id, "method": method}
            if params is not None:
                body["params"] = params
            resp = await client.post(BASE + endpoint, json=body)
            assert resp.status_code == 202, resp.status_code
            # 从同一条 SSE 流里读回对应 id 的响应
            async for line in lines:
                if line.startswith("data:"):
                    obj = json.loads(line[5:].strip())
                    if obj.get("id") == req_id:
                        return obj
            raise RuntimeError("SSE 响应超时")

        async def notify(method: str):
            resp = await client.post(
                BASE + endpoint, json={"jsonrpc": "2.0", "method": method}
            )
            assert resp.status_code == 202

        init = await request(
            1,
            "initialize",
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "smoke-test", "version": "1.0"},
            },
        )
        show("initialize", init)
        assert init["result"]["serverInfo"]["name"] == "fay-teacher-db"

        await notify("notifications/initialized")

        tools = await request(2, "tools/list")
        names = [t["name"] for t in tools["result"]["tools"]]
        print("[MCP] tools:", names)
        assert set(names) == {"search_teachers", "get_teacher", "list_teachers"}

        call = await request(
            3,
            "tools/call",
            {"name": "get_teacher", "arguments": {"name": "陈光喜"}},
        )
        text = call["result"]["content"][0]["text"]
        show("tools/call get_teacher(陈光喜)", call)
        assert "陈光喜" in text and "chgx@guet.edu.cn" in text

        call = await request(
            4,
            "tools/call",
            {"name": "search_teachers", "arguments": {"query": "人工智能", "limit": 3}},
        )
        text = call["result"]["content"][0]["text"]
        show("tools/call search_teachers(人工智能)", call)
        assert "教师数据库" in text

        call = await request(5, "tools/call", {"name": "list_teachers", "arguments": {}})
        text = call["result"]["content"][0]["text"]
        print("[MCP] list_teachers 文本长度:", len(text), "包含陈光喜:", "陈光喜" in text)
        assert "陈光喜" in text

        # 预启动会把用户整句中文问题传进来，验证中文→英文关键词映射
        call = await request(
            6,
            "tools/call",
            {
                "name": "search_teachers",
                "arguments": {"query": "哪位老师研究人工智能", "limit": 5},
            },
        )
        text = call["result"]["content"][0]["text"]
        show("tools/call search_teachers(哪位老师研究人工智能)", call)
        assert "陈光喜" in text or "丁数学" in text


async def main() -> None:
    async with httpx.AsyncClient(timeout=httpx.Timeout(30)) as client:
        await rest_checks(client)
        await mcp_checks(client)
    print("\n全部通过：REST 教师接口 + MCP SSE 数字人取数链路")


if __name__ == "__main__":
    asyncio.run(main())
