"""应用入口。

启动：uvicorn main:app --reload --port 8000
- 文档：http://127.0.0.1:8000/docs
- 教师接口：/api/teachers
- 数字人（Fay）MCP：/mcp/sse
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.db.engine import engine
from app.mcp.sse_server import router as mcp_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    debug=settings.DEBUG,
    lifespan=lifespan,
)

# 开发期允许前端跨域访问
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

# 业务接口统一 /api 前缀
app.include_router(api_router, prefix=settings.API_PREFIX)
# MCP 单独挂载，路径是 /mcp/sse（不含 /api 前缀）
app.include_router(mcp_router)
