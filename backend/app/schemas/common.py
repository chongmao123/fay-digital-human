"""统一响应与分页契约。"""

from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class R(BaseModel, Generic[T]):
    """统一响应结构：code=0 表示成功。"""

    code: int = Field(default=0)
    message: str = Field(default="success")
    data: T | None = Field(default=None)

    @classmethod
    def ok(cls, data: T | None = None, message: str = "success") -> "R[T]":
        return cls(code=0, message=message, data=data)

    @classmethod
    def fail(cls, code: int, message: str) -> "R[T]":
        return cls(code=code, message=message, data=None)


class PageParams(BaseModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=200)

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


class PageResult(BaseModel, Generic[T]):
    total: int = Field(default=0)
    items: list[T] = Field(default_factory=list)
