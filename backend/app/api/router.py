"""路由汇总：业务接口（挂在 /api 下）。MCP 路由在 main.py 单独挂载。"""

from fastapi import APIRouter

from app.api.routes import health, platform, teachers

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(teachers.router)
# 前端「琥珀AI数字人」真实模式使用的平台接口
api_router.include_router(platform.router)
