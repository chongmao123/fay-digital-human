"""平台接口：给「琥珀AI数字人」前端（真实模式 VITE_USE_MOCK=false）使用。

前端 http 实例的响应拦截器直接返回 response.data，所以这里的成功响应
都是**裸数据对象**（不是 R<T> 包裹），与 `frontend/src/types/*.ts` 逐字段对齐。
"""

import hashlib
import hmac
import time
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Body, Header, HTTPException, Request

from app.core.store import store
from app.core.teacher_profiles import research_zh, room_zh, summary_zh, title_zh
from app.db.engine import AsyncSessionLocal
from app.mcp.teacher_tools import _smart_search
from app.models.teacher import Teacher
from app.repositories.teacher_repository import TeacherRepository

router = APIRouter(tags=["platform"])

AUTH_SECRET = "fay-digital-human-dev-secret"


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


# ------------------------------------------------------------------ 鉴权
def _sign(value: str) -> str:
    return hmac.new(AUTH_SECRET.encode(), value.encode(), hashlib.sha256).hexdigest()[:32]


def _make_token(user_id: str) -> str:
    return f"{user_id}.{_sign(user_id)}"


def _public_user(user: dict[str, Any]) -> dict[str, Any]:
    data = {k: v for k, v in user.items() if k not in ("password", "weatherApiKey")}
    data["weatherApiKeyConfigured"] = bool(
        user.get("weatherApiKeyConfigured") or user.get("weatherApiKey")
    )
    return data


async def _current_user(authorization: str | None) -> dict[str, Any] | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization[7:].strip()
    if "." not in token:
        return None
    user_id, signature = token.rsplit(".", 1)
    if not hmac.compare_digest(signature, _sign(user_id)):
        return None
    return await store.find("users", user_id)


@router.post("/auth/login", summary="登录（返回 AuthSession）")
async def login(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    account = str(payload.get("account") or "").strip()
    password = str(payload.get("password") or "")
    if not account or not password:
        raise HTTPException(status_code=400, detail="请输入账号和密码")

    users = await store.list("users")
    user = next(
        (
            u
            for u in users
            if u.get("account") == account or u.get("username") == account
        ),
        None,
    )
    if user is None or _hash_password(password) != str(user.get("password", "")):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    if user.get("status") == "disabled":
        raise HTTPException(status_code=403, detail="当前账号已被禁用，请联系管理员")

    remember = bool(payload.get("remember30Days"))
    ttl_ms = (30 * 24 * 3600 * 1000) if remember else (12 * 3600 * 1000)
    return {
        "token": _make_token(str(user["id"])),
        "user": _public_user(user),
        "expiresAt": int(time.time() * 1000) + ttl_ms,
        "remember30Days": remember,
    }


@router.get("/auth/me", summary="当前用户")
async def me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = await _current_user(authorization)
    if user is None:
        raise HTTPException(status_code=401, detail="登录已过期，请重新登录")
    return _public_user(user)


@router.post("/auth/logout", summary="退出登录")
async def logout() -> dict[str, bool]:
    return {"ok": True}


# ------------------------------------------------------------------ 用户
@router.get("/users", summary="用户列表")
async def list_users() -> list[dict[str, Any]]:
    return [_public_user(u) for u in await store.list("users")]


@router.post("/users", status_code=201, summary="新增用户")
async def create_user(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    users = await store.list("users")
    account = str(payload.get("account") or f"user_{int(time.time())}")
    if any(u.get("account") == account for u in users):
        raise HTTPException(status_code=409, detail="账号已存在")
    item = dict(payload)
    item["id"] = f"u-{int(time.time() * 1000)}"
    item["username"] = item.get("username") or account
    item["account"] = account
    item["role"] = item.get("role") or "user"
    item["permissions"] = item.get("permissions") or []
    item["status"] = item.get("status") or "enabled"
    item["password"] = _hash_password(item.get("password") or "123456")
    item["weatherApiKeyConfigured"] = bool(item.get("weatherApiKey"))
    item["createdAt"] = _now()
    return _public_user(await store.add("users", item))


@router.put("/users/{user_id}", summary="修改用户")
async def update_user(user_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    patch = dict(payload)
    if "weatherApiKey" in patch:
        patch["weatherApiKeyConfigured"] = bool(patch["weatherApiKey"])
    if patch.get("password") is None:
        patch.pop("password", None)
    else:
        patch["password"] = _hash_password(str(patch["password"]))
    updated = await store.update("users", user_id, patch)
    if updated is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    return _public_user(updated)


@router.patch("/users/{user_id}/status", summary="启用/禁用用户")
async def toggle_user_status(user_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, bool]:
    updated = await store.update("users", user_id, {"status": payload.get("status", "enabled")})
    if updated is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    return {"ok": True}


@router.delete("/users/{user_id}", summary="删除用户")
async def delete_user(user_id: str) -> dict[str, bool]:
    if not await store.remove("users", user_id):
        raise HTTPException(status_code=404, detail="用户不存在")
    return {"ok": True}


# ------------------------------------------------------------------ 通用实体 CRUD
ENTITY_CONFIG = {
    "digital-humans": ("digitalHumans", "dh"),
    "avatars": ("avatars", "av"),
    "backgrounds": ("backgrounds", "bg"),
    "voices": ("voices", "vc"),
    "resources": ("resources", "res"),
    "agents": ("agents", "ag"),
    "client-versions": ("clientVersions", "ver"),
    "knowledge-bases": ("knowledgeBases", "kb"),
}


def _crud_router(path: str, collection: str, prefix: str) -> APIRouter:
    sub = APIRouter()

    @sub.get(f"/{path}", name=f"list_{collection}")
    async def list_items(request: Request) -> list[dict[str, Any]]:
        params = dict(request.query_params)
        return await store.list(collection, **params)

    @sub.post(f"/{path}", status_code=201, name=f"create_{collection}")
    async def create_item(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
        item = dict(payload or {})
        item.pop("id", None)
        item["id"] = f"{prefix}-{int(time.time() * 1000)}"
        item.setdefault("status", "enabled")
        item["createdAt"] = _now()
        return await store.add(collection, item)

    @sub.put(f"/{path}/{{item_id}}", name=f"update_{collection}")
    async def update_item(item_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
        updated = await store.update(collection, item_id, payload or {})
        if updated is None:
            raise HTTPException(status_code=404, detail="记录不存在")
        return updated

    @sub.patch(f"/{path}/{{item_id}}/status", name=f"status_{collection}")
    async def toggle_status(item_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, bool]:
        updated = await store.update(collection, item_id, {"status": payload.get("status", "enabled")})
        if updated is None:
            raise HTTPException(status_code=404, detail="记录不存在")
        return {"ok": True}

    @sub.delete(f"/{path}/{{item_id}}", name=f"delete_{collection}")
    async def delete_item(item_id: str) -> dict[str, bool]:
        if not await store.remove(collection, item_id):
            raise HTTPException(status_code=404, detail="记录不存在")
        return {"ok": True}

    return sub


for _path, (_collection, _prefix) in ENTITY_CONFIG.items():
    router.include_router(_crud_router(_path, _collection, _prefix))


# ------------------------------------------------------------------ 知识库：文件 / 问答
async def _require_kb(kb_id: str) -> dict[str, Any]:
    kb = await store.find("knowledgeBases", kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail="知识库不存在")
    return kb


async def _sync_kb_count(kb_id: str) -> None:
    kb = await store.find("knowledgeBases", kb_id)
    if kb is None:
        return
    files = await store.list("docFiles", kbId=kb_id)
    qa = await store.list("qaPairs", kbId=kb_id)
    count = len(files) if kb.get("kbType") == "doc" else len(qa)
    await store.update("knowledgeBases", kb_id, {"itemCount": count})


@router.get("/knowledge-bases/{kb_id}/files", summary="知识库文档列表")
async def list_kb_files(kb_id: str) -> list[dict[str, Any]]:
    await _require_kb(kb_id)
    return await store.list("docFiles", kbId=kb_id)


@router.post("/knowledge-bases/{kb_id}/files", status_code=201, summary="添加知识库文档")
async def add_kb_file(kb_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    await _require_kb(kb_id)
    item = dict(payload or {})
    item.pop("id", None)
    item["id"] = f"df-{int(time.time() * 1000)}"
    item["kbId"] = kb_id
    item["createdAt"] = _now()
    created = await store.add("docFiles", item)
    await _sync_kb_count(kb_id)
    return created


@router.delete("/knowledge-bases/{kb_id}/files/{file_id}", summary="删除知识库文档")
async def remove_kb_file(kb_id: str, file_id: str) -> dict[str, bool]:
    await _require_kb(kb_id)
    if not await store.remove("docFiles", file_id):
        raise HTTPException(status_code=404, detail="文档不存在")
    await _sync_kb_count(kb_id)
    return {"ok": True}


@router.get("/knowledge-bases/{kb_id}/qa", summary="知识库问答列表")
async def list_kb_qa(kb_id: str) -> list[dict[str, Any]]:
    await _require_kb(kb_id)
    return await store.list("qaPairs", kbId=kb_id)


@router.post("/knowledge-bases/{kb_id}/qa", status_code=201, summary="新增问答对")
async def add_kb_qa(kb_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    await _require_kb(kb_id)
    item = {
        "id": f"qa-{int(time.time() * 1000)}",
        "kbId": kb_id,
        "question": payload.get("question", ""),
        "answer": payload.get("answer", ""),
        "createdAt": _now(),
    }
    created = await store.add("qaPairs", item)
    await _sync_kb_count(kb_id)
    return created


@router.post("/knowledge-bases/{kb_id}/qa/batch-delete", summary="批量删除问答对")
async def batch_delete_kb_qa(kb_id: str, payload: dict[str, Any] = Body(...)) -> dict[str, bool]:
    await _require_kb(kb_id)
    ids = {str(x) for x in (payload.get("ids") or [])}
    for row in await store.list("qaPairs", kbId=kb_id):
        if str(row.get("id")) in ids:
            await store.remove("qaPairs", row["id"])
    await _sync_kb_count(kb_id)
    return {"ok": True}


# ------------------------------------------------------------------ 数据看板
@router.get("/dashboard/admin/overview", summary="管理员概览")
async def admin_overview() -> dict[str, Any]:
    dash = await store.dashboard()
    overview = dict(dash.get("adminOverview") or {})
    users = await store.list("users")
    digital_humans = await store.list("digitalHumans")
    kbs = await store.list("knowledgeBases")
    resources = await store.list("resources")
    overview.update(
        activeUserCount=len([u for u in users if u.get("status") == "enabled"]),
        activeDigitalHumanCount=len([d for d in digital_humans if d.get("status") == "enabled"]),
        docKnowledgeBaseCount=len([k for k in kbs if k.get("kbType") == "doc"]),
        qaKnowledgeBaseCount=len([k for k in kbs if k.get("kbType") == "qa"]),
        videoResourceCount=len([r for r in resources if r.get("resourceType") == "video"]),
        docResourceCount=len([r for r in resources if r.get("resourceType") == "doc"]),
        model3dResourceCount=len([r for r in resources if r.get("resourceType") == "model3d"]),
    )
    return overview


@router.get("/dashboard/usage-trend", summary="使用趋势")
async def usage_trend(range: str = "day", digitalHumanId: str | None = None) -> list[dict[str, Any]]:
    dash = await store.dashboard()
    trend = list(dash.get("usageTrend") or [])
    factor = {"day": 1, "month": 6, "year": 24}.get(range, 1)
    return [{"date": p["date"], "interactions": int(p["interactions"] * factor)} for p in trend]


@router.get("/dashboard/admin/models", summary="模型运行统计")
async def model_runtime(range: str = "today") -> list[dict[str, Any]]:
    dash = await store.dashboard()
    items = list(dash.get("modelRuntime") or [])
    mult = {"today": 1, "7d": 6, "30d": 22}.get(range, 6)
    result = []
    for m in items:
        row = dict(m)
        row["callCount"] = int(m.get("callCount", 0) * (mult / 6))
        row["tokenCount"] = int(m.get("tokenCount", 0) * (mult / 6))
        result.append(row)
    return result


@router.get("/dashboard/admin/storage", summary="存储用量")
async def storage_usage() -> dict[str, Any]:
    dash = await store.dashboard()
    return dict(dash.get("storageUsage") or {})


@router.get("/dashboard/user/workbench", summary="用户工作台")
async def user_workbench(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = await _current_user(authorization)
    if user is None:
        dash = await store.dashboard()
        return dict(dash.get("userWorkbench") or {})
    uid = user.get("id")
    mine = lambda rows: [r for r in rows if r.get("ownerUserId") == uid]
    dash = await store.dashboard()
    base = dict(dash.get("userWorkbench") or {})
    base.update(
        myDigitalHumanCount=len(mine(await store.list("digitalHumans"))),
        myAvatarCount=len(mine(await store.list("avatars"))),
        myBackgroundCount=len(mine(await store.list("backgrounds"))),
        myVoiceCount=len(mine(await store.list("voices"))),
        myKnowledgeBaseCount=len(mine(await store.list("knowledgeBases"))),
        myResourceCount=len(mine(await store.list("resources"))),
    )
    return base


# ------------------------------------------------------------------ 客户端运行时
@router.get("/client/hot-update", summary="客户端热更新")
async def hot_update() -> dict[str, Any]:
    versions = await store.list("clientVersions")
    versions.sort(key=lambda v: str(v.get("createdAt", "")), reverse=True)
    latest = versions[0] if versions else {}
    return {
        "hasUpdate": bool(latest),
        "latestVersion": latest.get("version", "1.0.0"),
        "files": [latest.get("packageName")] if latest.get("packageName") else [],
    }


@router.get("/client/weather", summary="客户端天气")
async def weather() -> dict[str, Any]:
    return {
        "city": "北京",
        "temperature": "6°C",
        "condition": "晴",
        "icon": "sunny",
        "updatedAt": datetime.now().strftime("%H:%M"),
    }


def _teacher_single_answer(t: Teacher, question: str) -> str:
    """针对「某一位老师」按问题意图组织中文回答。"""
    name = t.name
    title = title_zh(name, t.title)
    research = research_zh(name, t.research, t.summary)
    room = room_zh(name, t.room)
    email = t.email or "暂未公开"
    q = question

    if "邮箱" in q or "email" in q.lower() or "邮件" in q:
        return f"{name}（{title}）的邮箱是：{email}。"
    if "办公室" in q or "在哪" in q or "地址" in q:
        return f"{name}（{title}）的办公室在{room}。"
    if "研究方向" in q or "研究什么" in q or "研究领域" in q or "做什么研究" in q:
        return f"{name}（{title}）的研究方向是：{research}。"
    if "职务" in q or "职位" in q or "担任" in q:
        return f"{name}（{title}）：{summary_zh(name) or title}。"
    summary = summary_zh(name)
    head = f"{name}，{title}" + (f"，{summary}" if summary else "") + "。"
    return f"{head}研究方向：{research}。邮箱：{email}，办公室：{room}。"


def _teacher_list_answer(teachers: list[Teacher], question: str) -> str:
    """多位老师时输出精简名单，超过 200 字时截断并加「等」。"""
    if "副教授" in question:
        teachers = [t for t in teachers if t.title == "Associate Professor"]
    elif "教授" in question:
        teachers = [t for t in teachers if t.title == "Professor"]
    elif "讲师" in question:
        teachers = [t for t in teachers if t.title == "Lecturer"]
    if not teachers:
        return "没有找到符合条件的老师。"

    parts = [
        f"{t.name}（{title_zh(t.name, t.title)}，{research_zh(t.name, t.research, t.summary)}）"
        for t in teachers
    ]
    prefix = "为您找到以下老师："
    text = prefix + "；".join(parts) + "。"
    if len(text) > 200:
        budget = 200 - len("等。")
        selected: list[str] = []
        used = len(prefix)
        for part in parts:
            add = len(part) + (1 if selected else 0)
            if used + add > budget:
                break
            selected.append(part)
            used += add
        text = prefix + "；".join(selected) + "等。"
    return text


@router.post("/client/chat", summary="数字人对话（接教师数据库）")
async def client_chat(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    question = str(payload.get("question") or "").strip()
    digital_human_id = payload.get("digitalHumanId")

    # 1) 问答知识库优先
    dash = await store.dashboard()
    _ = dash
    kb_ids: list[str] = []
    if digital_human_id:
        dh = await store.find("digitalHumans", str(digital_human_id))
        if dh:
            kb_ids = list(dh.get("knowledgeBaseIds") or [])

    qa_rows = await store.list("qaPairs")
    matched_qa = None
    for row in qa_rows:
        if kb_ids and row.get("kbId") not in kb_ids:
            continue
        q = str(row.get("question") or "")
        if q and (q[:4] in question or question in q):
            matched_qa = row
            break

    reply_text = ""
    source = "llm"

    if matched_qa:
        reply_text = str(matched_qa.get("answer") or "")
        source = "knowledge_base"
    else:
        # 2) 教师数据库检索（复用 MCP 同一套中文关键词映射）
        async with AsyncSessionLocal() as session:
            teachers = await _smart_search(TeacherRepository(session), question, 10)
        if teachers:
            mentioned = [t for t in teachers if t.name and t.name in question]
            if mentioned:
                reply_text = _teacher_single_answer(mentioned[0], question)
            else:
                reply_text = _teacher_list_answer(teachers, question)
            source = "knowledge_base"
        elif any(w in question for w in ("老师", "教师", "教授", "副教授", "讲师", "师资")):
            reply_text = "教师数据库中没有找到匹配的老师，可以说老师姓名或研究方向，例如「介绍一下陈光喜老师」。"
        else:
            reply_text = (
                f"您好，我是数字人。关于「{question[:24]}」，教师数据库里没有找到匹配信息，"
                "您可以换个说法再问我。"
            )

    # 回复限制 200 字
    if len(reply_text) > 200:
        reply_text = reply_text[:197] + "..."

    # 匹配后台资源关键词
    resources = await store.list("resources")
    matched_resources = [
        r
        for r in resources
        if r.get("status") == "enabled"
        and any(
            kw and (kw in question or kw in reply_text)
            for kw in (r.get("keywords") or [])
        )
    ]

    return {
        "replyText": reply_text,
        "matchedResources": matched_resources,
        "source": source,
    }
