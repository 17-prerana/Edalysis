from __future__ import annotations

import os
import shutil
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import HTTPException

from app.core.config import settings
from app.core.logging import logger
from app.schemas.dataset import CleaningHistoryEntry


@dataclass
class DatasetSession:
    dataset_id: str
    session_id: str
    filename: str
    encoding: str
    delimiter: str
    storage_path: Path
    original_df: pd.DataFrame
    current_df: pd.DataFrame
    undo_stack: List[pd.DataFrame] = field(default_factory=list)
    history: List[CleaningHistoryEntry] = field(default_factory=list)
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    last_accessed: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class StorageManager:
    """Thread-safe in-memory + temporary disk storage for uploaded datasets."""

    def __init__(self) -> None:
        self._datasets: Dict[str, DatasetSession] = {}
        self._lock = threading.RLock()

    def create_dataset(
        self,
        df: pd.DataFrame,
        filename: str,
        encoding: str,
        delimiter: str,
        raw_bytes: bytes,
        session_id: Optional[str] = None,
    ) -> DatasetSession:
        self.cleanup_expired()
        dataset_id = uuid.uuid4().hex[:16]
        sid = session_id or uuid.uuid4().hex
        dataset_dir = Path(settings.STORAGE_DIR) / dataset_id
        dataset_dir.mkdir(parents=True, exist_ok=True)

        # Save original CSV safely using server-generated ID (never client path)
        original_file = dataset_dir / "original.csv"
        original_file.write_bytes(raw_bytes)

        session = DatasetSession(
            dataset_id=dataset_id,
            session_id=sid,
            filename=filename,
            encoding=encoding,
            delimiter=delimiter,
            storage_path=dataset_dir,
            original_df=df.copy(deep=True),
            current_df=df.copy(deep=True),
        )
        with self._lock:
            self._datasets[dataset_id] = session
        logger.info("Created dataset %s (%s) for session %s", dataset_id, filename, sid[:8])
        return session

    def get_dataset(self, dataset_id: str, session_id: Optional[str] = None) -> DatasetSession:
        self.cleanup_expired()
        # Validate dataset_id format (alphanumeric hex only - prevents path traversal)
        if not dataset_id.isalnum():
            raise HTTPException(status_code=400, detail="Invalid dataset identifier.")
        with self._lock:
            ds = self._datasets.get(dataset_id)
            if ds is None:
                raise HTTPException(status_code=404, detail="Dataset not found or session expired.")
            if session_id and ds.session_id != session_id:
                raise HTTPException(status_code=403, detail="Access denied: dataset belongs to another session.")
            ds.last_accessed = datetime.now(timezone.utc)
            return ds

    def push_undo_state(self, ds: DatasetSession, entry: CleaningHistoryEntry) -> None:
        with self._lock:
            # Cap undo stack at 25 snapshots to bound memory usage
            if len(ds.undo_stack) >= 25:
                ds.undo_stack.pop(0)
            ds.undo_stack.append(ds.current_df.copy(deep=True))
            ds.history.append(entry)
            ds.updated_at = datetime.now(timezone.utc)

    def undo(self, dataset_id: str, session_id: Optional[str] = None) -> DatasetSession:
        ds = self.get_dataset(dataset_id, session_id)
        with self._lock:
            if not ds.undo_stack:
                raise HTTPException(status_code=400, detail="No cleaning operations to undo.")
            ds.current_df = ds.undo_stack.pop()
            if ds.history:
                ds.history.pop()
            ds.updated_at = datetime.now(timezone.utc)
            return ds

    def delete_dataset(self, dataset_id: str, session_id: Optional[str] = None) -> None:
        ds = self.get_dataset(dataset_id, session_id)
        with self._lock:
            self._datasets.pop(dataset_id, None)
            if ds.storage_path.exists():
                shutil.rmtree(ds.storage_path, ignore_errors=True)
        logger.info("Deleted dataset %s", dataset_id)

    def cleanup_expired(self) -> int:
        ttl = timedelta(minutes=settings.SESSION_TTL_MINUTES)
        now = datetime.now(timezone.utc)
        removed = 0
        with self._lock:
            expired_ids = [
                did for did, ds in self._datasets.items() if now - ds.last_accessed > ttl
            ]
            for did in expired_ids:
                ds = self._datasets.pop(did, None)
                if ds and ds.storage_path.exists():
                    shutil.rmtree(ds.storage_path, ignore_errors=True)
                removed += 1
        if removed:
            logger.info("Cleaned up %d expired dataset sessions", removed)
        return removed


storage_manager = StorageManager()
