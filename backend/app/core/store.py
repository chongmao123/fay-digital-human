"""平台数据的轻量 JSON 持久化（给前端「真实模式」提供数据）。

数据文件：app/data/store.json，首次从开发前端 mockData 导出；
所有增删改都会立即写回文件，重启后不丢。
"""

import asyncio
import copy
import json
from pathlib import Path
from typing import Any

from app.core.config import settings

STORE_PATH = settings.data_dir / "store.json"


class JsonStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = asyncio.Lock()
        self._data: dict[str, Any] = self._load()

    def _load(self) -> dict[str, Any]:
        if self.path.exists():
            return json.loads(self.path.read_text(encoding="utf-8"))
        return {}

    def _save(self) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(self._data, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        tmp.replace(self.path)

    async def list(self, collection: str, **filters: Any) -> list[dict[str, Any]]:
        async with self._lock:
            rows = list(self._data.get(collection, []))
            if filters:
                rows = [
                    row
                    for row in rows
                    if all(str(row.get(k)) == str(v) for k, v in filters.items() if v is not None)
                ]
            return copy.deepcopy(rows)

    async def find(self, collection: str, item_id: str) -> dict[str, Any] | None:
        async with self._lock:
            for row in self._data.get(collection, []):
                if str(row.get("id")) == str(item_id):
                    return copy.deepcopy(row)
            return None

    async def add(self, collection: str, item: dict[str, Any]) -> dict[str, Any]:
        async with self._lock:
            self._data.setdefault(collection, []).append(item)
            self._save()
            return copy.deepcopy(item)

    async def update(
        self, collection: str, item_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        async with self._lock:
            for row in self._data.get(collection, []):
                if str(row.get("id")) == str(item_id):
                    for key, value in patch.items():
                        if key not in ("id", "createdAt"):
                            row[key] = value
                    self._save()
                    return copy.deepcopy(row)
            return None

    async def remove(self, collection: str, item_id: str) -> bool:
        async with self._lock:
            rows = self._data.get(collection, [])
            new_rows = [r for r in rows if str(r.get("id")) != str(item_id)]
            if len(new_rows) == len(rows):
                return False
            self._data[collection] = new_rows
            self._save()
            return True

    async def dashboard(self) -> dict[str, Any]:
        async with self._lock:
            return copy.deepcopy(self._data.get("dashboard", {}))


store = JsonStore(STORE_PATH)
