"""健康检查。"""

from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health", summary="健康检查")
async def health() -> dict:
    return {"status": "ok", "service": "fay-digital-human-backend"}
