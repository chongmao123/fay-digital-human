"""前端对接冒烟测试：按前端「真实模式」的契约逐个调用平台接口。

运行（backend 目录，服务已启动）：
    .venv\\Scripts\\python.exe tools\\platform_smoke.py
"""

import asyncio
import json

import httpx

BASE = "http://127.0.0.1:8000"


def show(title: str, payload) -> None:
    print("\n--- " + title + " ---")
    print(json.dumps(payload, ensure_ascii=False, indent=2)[:900])


async def main() -> None:
    async with httpx.AsyncClient(timeout=httpx.Timeout(20)) as c:
        # 登录
        r = await c.post(
            BASE + "/api/auth/login",
            json={"account": "admin", "password": "123456", "remember30Days": True, "terminal": "admin"},
        )
        assert r.status_code == 200, r.text
        session = r.json()
        token = session["token"]
        assert session["user"]["role"] == "admin" and "password" not in session["user"]
        print("[login] OK user =", session["user"]["username"], "role =", session["user"]["role"])
        headers = {"Authorization": f"Bearer {token}"}

        # 错误密码 → 401 + message 字段
        r = await c.post(BASE + "/api/auth/login", json={"account": "admin", "password": "bad"})
        assert r.status_code == 401 and "message" in r.json(), r.text
        print("[login] 错误密码 ->", r.status_code, r.json()["message"])

        # /auth/me + /users
        r = await c.get(BASE + "/api/auth/me", headers=headers)
        assert r.status_code == 200, r.text
        r = await c.get(BASE + "/api/users", headers=headers)
        assert r.status_code == 200 and len(r.json()) >= 2
        print("[users] count =", len(r.json()))

        # 各模块列表（与前端真实模式路径一致）
        for path in [
            "/api/digital-humans",
            "/api/avatars",
            "/api/backgrounds",
            "/api/voices",
            "/api/knowledge-bases?kbType=doc",
            "/api/knowledge-bases?kbType=qa",
            "/api/resources?resourceType=video",
            "/api/agents",
            "/api/client-versions",
        ]:
            r = await c.get(BASE + path, headers=headers)
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
            print(f"[list] {path} -> {len(r.json())} 条")

        # 看板
        for path in [
            "/api/dashboard/admin/overview",
            "/api/dashboard/usage-trend?range=day",
            "/api/dashboard/admin/models?range=today",
            "/api/dashboard/admin/storage",
            "/api/dashboard/user/workbench",
        ]:
            r = await c.get(BASE + path, headers=headers)
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
            show("GET " + path, r.json())

        # 增删改（用 client-versions 验证通用 CRUD）
        r = await c.post(
            BASE + "/api/client-versions",
            headers=headers,
            json={"version": "9.9.9", "packageName": "test.zip", "fileSizeMb": 1.0},
        )
        assert r.status_code == 201, r.text
        item = r.json()
        print("[CRUD] 新增 ->", item["id"], item["version"])
        r = await c.put(
            BASE + f"/api/client-versions/{item['id']}", headers=headers, json={"releaseNotes": "smoke"}
        )
        assert r.status_code == 200 and r.json()["releaseNotes"] == "smoke"
        r = await c.patch(
            BASE + f"/api/client-versions/{item['id']}/status", headers=headers, json={"status": "disabled"}
        )
        assert r.status_code == 200
        r = await c.delete(BASE + f"/api/client-versions/{item['id']}", headers=headers)
        assert r.status_code == 200
        print("[CRUD] 改/状态/删 OK")

        # 知识库问答增查删
        r = await c.get(BASE + "/api/knowledge-bases?kbType=qa", headers=headers)
        kb_id = r.json()[0]["id"]
        r = await c.post(
            BASE + f"/api/knowledge-bases/{kb_id}/qa",
            headers=headers,
            json={"question": "冒烟问题", "answer": "冒烟回答"},
        )
        assert r.status_code == 201, r.text
        qa_id = r.json()["id"]
        r = await c.post(
            BASE + f"/api/knowledge-bases/{kb_id}/qa/batch-delete",
            headers=headers,
            json={"ids": [qa_id]},
        )
        assert r.status_code == 200
        print("[KB] 问答增删 OK")

        # 客户端运行时
        r = await c.get(BASE + "/api/client/hot-update", headers=headers)
        assert r.status_code == 200
        show("GET /api/client/hot-update", r.json())
        r = await c.get(BASE + "/api/client/weather", headers=headers)
        assert r.status_code == 200
        print("[client] weather =", r.json()["city"], r.json()["temperature"])

        # 对话：数字人从教师数据库取数
        r = await c.get(BASE + "/api/digital-humans", headers=headers)
        dh_id = r.json()[0]["id"]
        r = await c.post(
            BASE + "/api/client/chat",
            headers=headers,
            json={"digitalHumanId": dh_id, "question": "介绍一下陈光喜老师", "history": []},
        )
        assert r.status_code == 200, r.text
        reply = r.json()
        show("POST /api/client/chat（介绍陈光喜）", reply)
        assert "陈光喜" in reply["replyText"], reply["replyText"]
        assert "研究方向" in reply["replyText"], reply["replyText"]
        assert "Professor" not in reply["replyText"], reply["replyText"]

        # 按意图回答：邮箱 / 职称名单
        r = await c.post(
            BASE + "/api/client/chat",
            headers=headers,
            json={"digitalHumanId": dh_id, "question": "陈光喜老师的邮箱是什么", "history": []},
        )
        reply = r.json()
        show("POST /api/client/chat（邮箱）", reply)
        assert "chgx@guet.edu.cn" in reply["replyText"], reply["replyText"]

        r = await c.post(
            BASE + "/api/client/chat",
            headers=headers,
            json={"digitalHumanId": dh_id, "question": "学院有哪些教授", "history": []},
        )
        reply = r.json()
        show("POST /api/client/chat（教授名单）", reply)
        assert "陈光喜" in reply["replyText"] and "副教授" not in reply["replyText"], reply["replyText"]

        # 智能体/对话回归：多老师名单
        r = await c.post(
            BASE + "/api/client/chat",
            headers=headers,
            json={"digitalHumanId": dh_id, "question": "哪位老师研究人工智能", "history": []},
        )
        reply = r.json()
        show("POST /api/client/chat（人工智能）", reply)
        assert "陈光喜" in reply["replyText"] or "丁数学" in reply["replyText"]

    print("\n平台接口全部通过：登录/用户/各模块 CRUD/看板/客户端/对话接教师库")


if __name__ == "__main__":
    asyncio.run(main())
