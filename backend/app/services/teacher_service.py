"""教师业务层。"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BizException
from app.models.teacher import Teacher
from app.repositories.teacher_repository import TeacherRepository
from app.schemas.teacher import TeacherCreate, TeacherUpdate


class TeacherService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = TeacherRepository(session)

    async def get_or_404(self, pk: int) -> Teacher:
        obj = await self.repo.get(pk)
        if obj is None:
            raise BizException(code=40400, message="教师不存在")
        return obj

    async def page(
        self, *, keyword: str | None, title: str | None, page: int, page_size: int
    ) -> tuple[int, list[Teacher]]:
        return await self.repo.page(
            keyword=keyword, title=title, page=page, page_size=page_size
        )

    async def create(self, payload: TeacherCreate) -> Teacher:
        obj = Teacher(**payload.model_dump())
        await self.repo.create(obj)
        await self.session.commit()
        await self.session.refresh(obj)
        return obj

    async def update(self, pk: int, payload: TeacherUpdate) -> Teacher:
        obj = await self.get_or_404(pk)
        for key, value in payload.model_dump(exclude_unset=True).items():
            setattr(obj, key, value)
        await self.session.commit()
        await self.session.refresh(obj)
        return obj

    async def delete(self, pk: int) -> None:
        await self.get_or_404(pk)
        await self.repo.delete(pk)
        await self.session.commit()
