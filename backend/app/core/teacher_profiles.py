"""教师中文资料：数据库原始资料是英文，这里补充中文摘要，供数字人回答使用。"""

import json
from functools import lru_cache

from app.core.config import settings

TITLE_ZH = {
    "Professor": "教授",
    "Associate Professor": "副教授",
    "Lecturer": "讲师",
}


@lru_cache
def _profiles() -> dict:
    path = settings.data_dir / "teacher_zh.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def get_profile(name: str) -> dict:
    return _profiles().get(name, {})


def title_zh(name: str, title: str | None) -> str:
    return get_profile(name).get("title_zh") or TITLE_ZH.get(title or "", title or "教师")


def research_zh(name: str, research: str | None, fallback: str | None = None) -> str:
    value = get_profile(name).get("research_zh")
    if value:
        return value
    return " ".join(str(research or fallback or "").split()) or "暂无公开研究方向"


def room_zh(name: str, room: str | None) -> str:
    return get_profile(name).get("room_zh") or room or "—"


def summary_zh(name: str) -> str:
    return get_profile(name).get("summary_zh") or ""
