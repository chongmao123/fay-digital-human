"""给数字人（Fay）调用的教师查询工具：直接查后端数据库。"""

from app.core.teacher_profiles import research_zh, room_zh, title_zh
from app.db.engine import AsyncSessionLocal
from app.models.teacher import Teacher
from app.repositories.teacher_repository import TeacherRepository

# 教师库里的研究方向是英文的，用户用中文提问（预启动会把整句问题传进来）时
# 需要做一层关键词映射，否则「哪位老师研究人工智能」这类问题会查不到。
KEYWORD_MAP: dict[str, list[str]] = {
    "人工智能": ["artificial intelligence", "intelligence", "machine learning", "intelligent"],
    "机器学习": ["machine learning"],
    "计算机视觉": ["computer vision", "image", "vision"],
    "自然语言": ["natural language", "nlp"],
    "网络安全": ["security", "cryptography"],
    "大数据": ["big data", "data"],
    "教育": ["education", "educational"],
    "教授": ["Professor"],
    "副教授": ["Associate Professor"],
    "讲师": ["Lecturer"],
}

TOOL_DEFS = [
    {
        "name": "search_teachers",
        "description": (
            "从后端教师数据库中检索教师信息。当用户询问某位教师、某职称/研究方向有哪些老师、"
            "教师的联系方式或办公室时调用。query 可以直接传用户的问题或关键词"
            "（姓名、职称、研究方向等），返回匹配的教师摘要。"
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "搜索关键词，例如：陈光喜、人工智能、Professor",
                },
                "limit": {
                    "type": "integer",
                    "description": "最多返回几条，默认 5",
                    "default": 5,
                },
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_teacher",
        "description": (
            "按姓名获取某位教师的完整信息（职称、邮箱、办公室、职务、经历、研究方向）。"
            "当用户明确问到某位老师时调用。"
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "教师姓名，例如：陈光喜"},
            },
            "required": ["name"],
        },
    },
    {
        "name": "list_teachers",
        "description": "列出教师数据库中的所有教师（姓名、职称、邮箱）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {
                    "type": "integer",
                    "description": "最多返回几条，默认 50",
                    "default": 50,
                },
            },
        },
    },
]


def _one_line(text: str | None, max_len: int = 200) -> str:
    if not text:
        return "—"
    flat = " ".join(str(text).split())
    return flat if len(flat) <= max_len else flat[:max_len] + "…"


def format_brief(t: Teacher) -> str:
    return (
        f"- {t.name}（{title_zh(t.name, t.title)}）｜邮箱：{t.email or '—'}"
        f"｜办公室：{room_zh(t.name, t.room)}｜研究方向：{_one_line(research_zh(t.name, t.research, t.summary))}"
    )


def format_detail(t: Teacher) -> str:
    lines = [
        f"姓名：{t.name}",
        f"英文名：{t.en_name or '—'}",
        f"职称：{title_zh(t.name, t.title)}",
        f"邮箱：{t.email or '—'}",
        f"办公室：{room_zh(t.name, t.room)}",
    ]
    if t.post:
        lines.append("职务：\n" + t.post)
    if t.experiences:
        lines.append("经历：\n" + t.experiences)
    if t.research:
        lines.append("研究方向：\n" + research_zh(t.name, t.research, t.summary))
    if t.summary:
        lines.append("简介：\n" + t.summary)
    return "\n".join(lines)


async def _smart_search(repo: TeacherRepository, query: str, limit: int) -> list[Teacher]:
    """优先直接检索；整句中文问题再按「教师姓名命中 / 中文关键词映射」补充结果。"""
    found: dict[int, Teacher] = {}

    for row in await repo.search(query, limit=limit):
        found[row.id] = row

    if query:
        lower = query.lower()
        all_teachers = await repo.list_enabled(limit=1000)
        for row in all_teachers:
            in_name = row.name and row.name in query
            in_en = row.en_name and row.en_name.lower() in lower
            if in_name or in_en:
                found[row.id] = row

        mapped_terms: list[str] = []
        for chinese, english_terms in KEYWORD_MAP.items():
            if chinese in query:
                mapped_terms.extend(english_terms)
        for term in mapped_terms[:6]:
            for row in await repo.search(term, limit=limit):
                found[row.id] = row

    return list(found.values())[:limit]


async def call_tool(name: str, arguments: dict) -> str:
    """执行 MCP 工具，返回给大模型的文本。"""
    limit_raw = arguments.get("limit")
    try:
        limit = max(1, min(int(limit_raw), 100)) if limit_raw is not None else 5
    except (TypeError, ValueError):
        limit = 5

    async with AsyncSessionLocal() as session:
        repo = TeacherRepository(session)

        if name == "search_teachers":
            query = str(arguments.get("query") or "").strip()
            rows = await _smart_search(repo, query, limit)
            if not rows:
                return f"教师数据库中没有找到与「{query}」匹配的教师。"
            return "以下是教师数据库中匹配的教师：\n" + "\n".join(
                format_brief(r) for r in rows
            )

        if name == "get_teacher":
            teacher_name = str(arguments.get("name") or "").strip()
            if not teacher_name:
                return "请提供教师姓名。"
            rows = await repo.find_by_name(teacher_name)
            if not rows:
                return f"教师数据库中没有找到姓名为「{teacher_name}」的教师。"
            if len(rows) > 1:
                return (
                    f"找到 {len(rows)} 位匹配「{teacher_name}」的教师，请用 search_teachers 进一步确认：\n"
                    + "\n".join(format_brief(r) for r in rows)
                )
            return format_detail(rows[0])

        if name == "list_teachers":
            rows = await repo.list_enabled(limit=limit)
            if not rows:
                return "教师数据库为空。"
            return f"教师数据库中共有 {len(rows)} 位教师（最多显示 {limit} 位）：\n" + "\n".join(
                format_brief(r) for r in rows
            )

        raise ValueError(f"未知工具：{name}")
