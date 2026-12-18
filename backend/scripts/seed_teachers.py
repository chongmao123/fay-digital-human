"""初始化教师库：建表 + 导入 app/data/teachers.json（幂等）。

用法（在 backend 目录下）：
    .venv\\Scripts\\python.exe scripts\\seed_teachers.py
"""

import asyncio
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.engine import AsyncSessionLocal, engine  # noqa: E402
from app.models.teacher import Teacher  # noqa: E402


def to_text(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, list):
        return "\n".join(str(x) for x in value)
    return str(value)


async def seed() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    data = json.loads(
        (settings.data_dir / "teachers.json").read_text(encoding="utf-8")
    )

    async with AsyncSessionLocal() as session:
        existing = set((await session.scalars(select(Teacher.name))).all())
        added = 0
        for index, item in enumerate(data, start=1):
            name = item.get("name")
            if not name or name in existing:
                continue
            session.add(
                Teacher(
                    name=name,
                    en_name=item.get("en_name"),
                    title=item.get("title"),
                    email=item.get("email"),
                    room=item.get("room"),
                    photo=item.get("photo"),
                    summary=to_text(item.get("desc")),
                    post=to_text(item.get("post")),
                    experiences=to_text(item.get("experiences")),
                    research=to_text(item.get("research")),
                    sort_no=index,
                )
            )
            added += 1
        await session.commit()
        total = await session.scalar(select(func.count()).select_from(Teacher))

    await engine.dispose()
    print(f"教师库初始化完成：新增 {added} 条，当前共 {total} 条")


if __name__ == "__main__":
    asyncio.run(seed())
