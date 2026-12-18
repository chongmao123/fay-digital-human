"""教师数据访问。"""

from sqlalchemy import delete as sa_delete
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.teacher import Teacher


class TeacherRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get(self, pk: int) -> Teacher | None:
        return await self.session.get(Teacher, pk)

    @staticmethod
    def _keyword_conditions(keyword: str) -> list:
        """多个关键词之间是 AND，每个关键词在任意字段命中即可。"""
        conditions = []
        for term in keyword.split():
            like = f"%{term}%"
            conditions.append(
                or_(
                    Teacher.name.like(like),
                    Teacher.en_name.like(like),
                    Teacher.title.like(like),
                    Teacher.research.like(like),
                    Teacher.post.like(like),
                    Teacher.summary.like(like),
                    Teacher.email.like(like),
                    Teacher.room.like(like),
                )
            )
        return conditions

    async def page(
        self,
        *,
        keyword: str | None = None,
        title: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[int, list[Teacher]]:
        conditions = []
        if keyword:
            conditions.extend(self._keyword_conditions(keyword))
        if title:
            conditions.append(Teacher.title == title)

        count_stmt = select(func.count()).select_from(Teacher)
        stmt = select(Teacher).order_by(Teacher.sort_no, Teacher.id)
        if conditions:
            count_stmt = count_stmt.where(*conditions)
            stmt = stmt.where(*conditions)

        total = await self.session.scalar(count_stmt) or 0
        rows = (
            await self.session.scalars(
                stmt.limit(page_size).offset((page - 1) * page_size)
            )
        ).all()
        return total, list(rows)

    async def search(self, keyword: str, limit: int = 5) -> list[Teacher]:
        stmt = select(Teacher).order_by(Teacher.sort_no, Teacher.id).limit(limit)
        if keyword:
            stmt = stmt.where(*self._keyword_conditions(keyword))
        return list((await self.session.scalars(stmt)).all())

    async def find_by_name(self, name: str) -> list[Teacher]:
        """先精确匹配姓名，再模糊匹配中英文名。"""
        exact = (
            await self.session.scalars(
                select(Teacher).where(Teacher.name == name).limit(2)
            )
        ).all()
        if exact:
            return list(exact)
        like = f"%{name}%"
        rows = (
            await self.session.scalars(
                select(Teacher)
                .where(or_(Teacher.name.like(like), Teacher.en_name.like(like)))
                .limit(5)
            )
        ).all()
        return list(rows)

    async def list_enabled(self, limit: int = 100) -> list[Teacher]:
        stmt = (
            select(Teacher)
            .where(Teacher.enabled.is_(True))
            .order_by(Teacher.sort_no, Teacher.id)
            .limit(limit)
        )
        return list((await self.session.scalars(stmt)).all())

    async def create(self, obj: Teacher) -> Teacher:
        self.session.add(obj)
        await self.session.flush()
        return obj

    async def delete(self, pk: int) -> int:
        result = await self.session.execute(
            sa_delete(Teacher).where(Teacher.id == pk)
        )
        return result.rowcount
