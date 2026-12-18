"""教师模块出入参。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TeacherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    en_name: str | None = None
    title: str | None = None
    email: str | None = None
    room: str | None = None
    photo: str | None = None
    summary: str | None = None
    post: str | None = None
    experiences: str | None = None
    research: str | None = None
    sort_no: int = 0
    enabled: bool = True


class TeacherCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=64, description="教师姓名")
    en_name: str | None = Field(default=None, max_length=128)
    title: str | None = Field(default=None, max_length=64, description="职称")
    email: str | None = Field(default=None, max_length=128)
    room: str | None = Field(default=None, max_length=255, description="办公室")
    photo: str | None = Field(default=None, max_length=255)
    summary: str | None = Field(default=None, description="简介，多行")
    post: str | None = Field(default=None, description="职务，多行")
    experiences: str | None = Field(default=None, description="经历，多行")
    research: str | None = Field(default=None, description="研究方向，多行")
    sort_no: int = 0


class TeacherUpdate(BaseModel):
    """部分更新：只传要改的字段。"""

    name: str | None = Field(default=None, min_length=1, max_length=64)
    en_name: str | None = Field(default=None, max_length=128)
    title: str | None = Field(default=None, max_length=64)
    email: str | None = Field(default=None, max_length=128)
    room: str | None = Field(default=None, max_length=255)
    photo: str | None = Field(default=None, max_length=255)
    summary: str | None = None
    post: str | None = None
    experiences: str | None = None
    research: str | None = None
    sort_no: int | None = None
    enabled: bool | None = None
