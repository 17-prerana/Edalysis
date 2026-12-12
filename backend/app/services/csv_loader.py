from __future__ import annotations

import csv
import io
import os
from pathlib import Path
from typing import Tuple

import chardet
import pandas as pd
from fastapi import HTTPException, UploadFile

from app.core.config import settings


def sanitize_filename(filename: str) -> str:
    """Strip any directory components and keep a safe basename."""
    base = Path(filename or "dataset.csv").name
    safe = "".join(c for c in base if c.isalnum() or c in ("-", "_", ".", " ")).strip()
    return safe or "dataset.csv"


def detect_encoding(raw_bytes: bytes) -> str:
    """Detect file encoding with UTF-8 preference and chardet fallback."""
    try:
        raw_bytes.decode("utf-8")
        return "utf-8"
    except UnicodeDecodeError:
        pass
    sample = raw_bytes[: min(len(raw_bytes), 100_000)]
    detected = chardet.detect(sample)
    enc = detected.get("encoding") or "latin-1"
    return enc


def detect_delimiter(text_sample: str) -> str:
    """Sniff CSV delimiter from common candidates."""
    candidates = [",", ";", "\t", "|"]
    try:
        sniffer = csv.Sniffer()
        dialect = sniffer.sniff(text_sample[:8192], delimiters="".join(candidates))
        if dialect.delimiter in candidates:
            return dialect.delimiter
    except csv.Error:
        pass
    # Fallback: pick delimiter with highest consistent count in first 5 lines
    lines = [ln for ln in text_sample.splitlines()[:5] if ln.strip()]
    if not lines:
        return ","
    best_delim = ","
    best_score = 0
    for d in candidates:
        counts = [ln.count(d) for ln in lines]
        if min(counts) > 0 and sum(counts) > best_score:
            best_score = sum(counts)
            best_delim = d
    return best_delim


def parse_csv_bytes(raw_bytes: bytes, filename: str) -> Tuple[pd.DataFrame, str, str]:
    """Validate and parse raw CSV bytes into a Pandas DataFrame."""
    if not raw_bytes or len(raw_bytes.strip()) == 0:
        raise HTTPException(status_code=400, detail="The uploaded CSV file is empty.")

    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    encoding = detect_encoding(raw_bytes)
    try:
        text = raw_bytes.decode(encoding, errors="strict")
    except (UnicodeDecodeError, LookupError):
        encoding = "latin-1"
        text = raw_bytes.decode("latin-1", errors="replace")

    delimiter = detect_delimiter(text)

    try:
        df = pd.read_csv(
            io.StringIO(text),
            sep=delimiter,
            engine="python",
            on_bad_lines="error",
        )
    except pd.errors.ParserError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Malformed CSV file: {str(exc)}. Please check column counts and quoting.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to parse CSV file '{filename}': {str(exc)}",
        ) from exc

    if df.empty or len(df.columns) == 0:
        raise HTTPException(
            status_code=400,
            detail="CSV file contains no readable columns or rows.",
        )

    # Clean up completely unnamed blank index columns if present, or rename cleanly
    df.columns = [str(c).strip() if str(c).strip() else f"column_{i}" for i, c in enumerate(df.columns)]
    return df, encoding, delimiter


async def load_uploaded_csv(file: UploadFile) -> Tuple[pd.DataFrame, str, str, str, bytes]:
    """Validate UploadFile and return (df, safe_filename, encoding, delimiter, raw_bytes)."""
    safe_name = sanitize_filename(file.filename or "dataset.csv")
    ext = os.path.splitext(safe_name)[1].lower()
    if ext != ".csv":
        raise HTTPException(
            status_code=400,
            detail="Only .csv files are supported. Please upload a valid CSV dataset.",
        )

    raw_bytes = await file.read()
    df, encoding, delimiter = parse_csv_bytes(raw_bytes, safe_name)
    return df, safe_name, encoding, delimiter, raw_bytes
