"""教师接口：给前端管理端做增删改查。"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.engine import get_session
from app.schemas.common import PageResult, R
from app.schemas.teacher import TeacherCreate, TeacherOut, TeacherUpdate
from app.services.teacher_service import TeacherService

router = APIRouter(prefix="/teachers", tags=["teachers"])


def get_service(session: AsyncSession = Depends(get_session)) -> TeacherService:
    return TeacherService(session)


@router.get("", response_model=R[PageResult[TeacherOut]], summary="分页查询教师")
async def page_teachers(
    keyword: str | None = Query(None, description="关键词（姓名/职称/研究方向等）"),
    title: str | None = Query(None, description="职称过滤，例如 Professor"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    service: TeacherService = Depends(get_service),
) -> R[PageResult[TeacherOut]]:
    total, rows = await service.page(
        keyword=keyword, title=title, page=page, page_size=page_size
    )
    return R.ok(
        PageResult(total=total, items=[TeacherOut.model_validate(r) for r in rows])
    )


@router.get("/{teacher_id}", response_model=R[TeacherOut], summary="教师详情")
async def get_teacher(
    teacher_id: int,
    service: TeacherService = Depends(get_service),
) -> R[TeacherOut]:
    obj = await service.get_or_404(teacher_id)
    return R.ok(TeacherOut.model_validate(obj))


@router.post("", response_model=R[TeacherOut], status_code=201, summary="新增教师")
async def create_teacher(
    payload: TeacherCreate,
    service: TeacherService = Depends(get_service),
) -> R[TeacherOut]:
    obj = await service.create(payload)
    return R.ok(TeacherOut.model_validate(obj), message="创建成功")


@router.put("/{teacher_id}", response_model=R[TeacherOut], summary="修改教师")
async def update_teacher(
    teacher_id: int,
    payload: TeacherUpdate,
    service: TeacherService = Depends(get_service),
) -> R[TeacherOut]:
    obj = await service.update(teacher_id, payload)
    return R.ok(TeacherOut.model_validate(obj), message="修改成功")


@router.delete("/{teacher_id}", response_model=R[None], summary="删除教师")
async def delete_teacher(
    teacher_id: int,
    service: TeacherService = Depends(get_service),
) -> R[None]:
    await service.delete(teacher_id)
    return R.ok(None, message="删除成功")
