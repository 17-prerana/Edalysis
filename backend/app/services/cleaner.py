from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from fastapi import HTTPException

from app.schemas.dataset import (
    CleaningComparison,
    CleaningHistoryEntry,
    CleaningOperationRequest,
    CleaningResponse,
)
from app.services.profiler import compute_quality_score
from app.services.storage import DatasetSession, storage_manager
from app.utils.json_utils import df_to_records


def _summary_snapshot(df: pd.DataFrame) -> Dict[str, Any]:
    return {
        "rows": int(len(df)),
        "columns": int(len(df.columns)),
        "missing_cells": int(df.isna().sum().sum()),
        "duplicate_rows": int(df.duplicated().sum()),
        "quality_score": compute_quality_score(df).overall_score,
    }


def build_comparison(ds: DatasetSession) -> CleaningComparison:
    orig = ds.original_df
    curr = ds.current_df
    orig_q = compute_quality_score(orig).overall_score
    curr_q = compute_quality_score(curr).overall_score
    return CleaningComparison(
        original_rows=int(len(orig)),
        current_rows=int(len(curr)),
        original_columns=int(len(orig.columns)),
        current_columns=int(len(curr.columns)),
        original_missing=int(orig.isna().sum().sum()),
        current_missing=int(curr.isna().sum().sum()),
        original_duplicates=int(orig.duplicated().sum()),
        current_duplicates=int(curr.duplicated().sum()),
        original_quality_score=orig_q,
        current_quality_score=curr_q,
        quality_improvement=round(curr_q - orig_q, 2),
    )


def _validate_columns(df: pd.DataFrame, cols: Optional[List[str]], single_col: Optional[str] = None) -> List[str]:
    if single_col:
        if single_col not in df.columns:
            raise HTTPException(status_code=400, detail=f"Column '{single_col}' not found in dataset.")
        return [single_col]
    if cols:
        missing = [c for c in cols if c not in df.columns]
        if missing:
            raise HTTPException(status_code=400, detail=f"Columns not found: {', '.join(missing)}")
        return cols
    return list(df.columns)


def get_duplicate_preview(df: pd.DataFrame, limit: int = 50) -> Dict[str, Any]:
    dup_mask = df.duplicated(keep=False)
    dup_count = int(df.duplicated(keep="first").sum())
    preview = df_to_records(df[dup_mask], limit=limit) if dup_count > 0 else []
    return {"duplicate_count": dup_count, "preview_rows": preview}


def execute_cleaning(ds: DatasetSession, req: CleaningOperationRequest) -> CleaningResponse:
    df = ds.current_df.copy(deep=True)
    before_snap = _summary_snapshot(df)
    op = req.operation
    affected_records = 0
    preview_rows: Optional[List[Dict[str, Any]]] = None
    cols_affected: List[str] = []
    description = ""

    if op == "drop_missing_rows":
        target_cols = _validate_columns(df, req.columns)
        mask = df[target_cols].isna().any(axis=1)
        affected_records = int(mask.sum())
        if req.preview_only:
            preview_rows = df_to_records(df[mask], limit=25)
        else:
            df = df.dropna(subset=target_cols).reset_index(drop=True)
        cols_affected = target_cols
        description = f"Removed {affected_records} rows with missing values"

    elif op == "drop_missing_columns":
        thresh_pct = req.threshold if req.threshold is not None else 50.0
        to_drop = [
            c for c in df.columns if (df[c].isna().mean() * 100.0) >= thresh_pct
        ]
        affected_records = len(to_drop)
        cols_affected = to_drop
        if not req.preview_only and to_drop:
            df = df.drop(columns=to_drop)
        description = f"Removed {len(to_drop)} columns with >= {thresh_pct}% missing values"

    elif op in ("fill_missing_mean", "fill_missing_median", "fill_missing_mode", "fill_missing_custom"):
        target_cols = _validate_columns(df, req.columns, req.column)
        filled_total = 0
        for col in target_cols:
            null_mask = df[col].isna()
            n_null = int(null_mask.sum())
            if n_null == 0:
                continue
            if op == "fill_missing_mean":
                if not pd.api.types.is_numeric_dtype(df[col]):
                    raise HTTPException(status_code=400, detail=f"Column '{col}' is not numerical for mean imputation.")
                fill_val = float(df[col].mean())
            elif op == "fill_missing_median":
                if not pd.api.types.is_numeric_dtype(df[col]):
                    raise HTTPException(status_code=400, detail=f"Column '{col}' is not numerical for median imputation.")
                fill_val = float(df[col].median())
            elif op == "fill_missing_mode":
                m = df[col].mode()
                if len(m) == 0:
                    continue
                fill_val = m.iloc[0]
            else:
                if req.custom_value is None:
                    raise HTTPException(status_code=400, detail="custom_value is required for custom fill.")
                fill_val = req.custom_value

            if not req.preview_only:
                df[col] = df[col].fillna(fill_val)
            filled_total += n_null
            cols_affected.append(col)

        affected_records = filled_total
        if req.preview_only and cols_affected:
            any_null = df[cols_affected].isna().any(axis=1)
            preview_rows = df_to_records(df[any_null], limit=25)
        description = f"Filled {affected_records} missing cells using {op.replace('fill_missing_', '')}"

    elif op == "remove_duplicates":
        dup_mask = df.duplicated(keep="first")
        affected_records = int(dup_mask.sum())
        if req.preview_only:
            preview_rows = df_to_records(df[df.duplicated(keep=False)], limit=25)
        else:
            df = df.drop_duplicates(keep="first").reset_index(drop=True)
        cols_affected = list(df.columns)
        description = f"Removed {affected_records} duplicate rows"

    elif op == "convert_type":
        cols = _validate_columns(df, req.columns, req.column)
        col = cols[0]
        target = req.target_type
        if not target:
            raise HTTPException(status_code=400, detail="target_type is required.")
        cols_affected = [col]
        try:
            if target == "int":
                converted = pd.to_numeric(df[col], errors="coerce")
                bad_count = int(converted.isna().sum() - df[col].isna().sum())
                if bad_count > 0 and converted.notna().sum() == 0:
                    raise ValueError(f"Cannot convert column '{col}' to integer.")
                affected_records = int(len(df))
                if not req.preview_only:
                    df[col] = converted.round().astype("Int64")
            elif target == "float":
                converted = pd.to_numeric(df[col], errors="coerce")
                if converted.notna().sum() == 0 and df[col].notna().sum() > 0:
                    raise ValueError(f"Cannot convert column '{col}' to float.")
                affected_records = int(len(df))
                if not req.preview_only:
                    df[col] = converted.astype(float)
            elif target == "string":
                affected_records = int(len(df))
                if not req.preview_only:
                    df[col] = df[col].astype("string")
            elif target == "boolean":
                true_vals = {"true", "1", "yes", "y", "t"}
                false_vals = {"false", "0", "no", "n", "f"}
                def _to_bool(v: Any) -> Optional[bool]:
                    if pd.isna(v):
                        return pd.NA
                    s = str(v).strip().lower()
                    if s in true_vals:
                        return True
                    if s in false_vals:
                        return False
                    return pd.NA
                affected_records = int(len(df))
                if not req.preview_only:
                    df[col] = df[col].map(_to_bool).astype("boolean")
            elif target == "datetime":
                converted = pd.to_datetime(df[col], errors="coerce", format="mixed")
                if converted.notna().sum() == 0 and df[col].notna().sum() > 0:
                    raise ValueError(f"Cannot parse column '{col}' as datetime.")
                affected_records = int(len(df))
                if not req.preview_only:
                    df[col] = converted
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        description = f"Converted column '{col}' to {target}"

    elif op in ("remove_outliers_iqr", "remove_outliers_zscore", "cap_outliers_iqr"):
        cols = _validate_columns(df, req.columns, req.column)
        num_cols = [c for c in cols if pd.api.types.is_numeric_dtype(df[c])]
        if not num_cols:
            raise HTTPException(status_code=400, detail="Selected column(s) must be numerical for outlier handling.")
        cols_affected = num_cols
        combined_mask = pd.Series(False, index=df.index)

        for col in num_cols:
            s = pd.to_numeric(df[col], errors="coerce")
            if op == "remove_outliers_zscore":
                z_thresh = req.threshold if req.threshold is not None else 3.0
                std = s.std()
                if std and std > 0:
                    z = ((s - s.mean()) / std).abs()
                    combined_mask |= z > z_thresh
            else:
                q1 = s.quantile(0.25)
                q3 = s.quantile(0.75)
                iqr = q3 - q1
                factor = req.threshold if req.threshold is not None else 1.5
                if iqr > 0:
                    lower = q1 - factor * iqr
                    upper = q3 + factor * iqr
                    col_mask = (s < lower) | (s > upper)
                    combined_mask |= col_mask
                    if op == "cap_outliers_iqr" and not req.preview_only:
                        df[col] = s.clip(lower=lower, upper=upper)

        affected_records = int(combined_mask.sum())
        if req.preview_only:
            preview_rows = df_to_records(df[combined_mask], limit=25)
        elif op in ("remove_outliers_iqr", "remove_outliers_zscore"):
            df = df[~combined_mask].reset_index(drop=True)
        action_word = "Capped" if op == "cap_outliers_iqr" else "Removed"
        description = f"{action_word} {affected_records} outlier records in {', '.join(num_cols)}"

    elif op == "drop_columns":
        cols = _validate_columns(df, req.columns, req.column)
        if len(cols) >= len(df.columns):
            raise HTTPException(status_code=400, detail="Cannot drop all columns from the dataset.")
        cols_affected = cols
        affected_records = len(cols)
        if not req.preview_only:
            df = df.drop(columns=cols)
        description = f"Dropped {len(cols)} column(s): {', '.join(cols)}"

    elif op == "rename_column":
        cols = _validate_columns(df, None, req.column)
        col = cols[0]
        if not req.new_name or not req.new_name.strip():
            raise HTTPException(status_code=400, detail="new_name is required.")
        new_name = req.new_name.strip()
        if new_name in df.columns and new_name != col:
            raise HTTPException(status_code=400, detail=f"Column '{new_name}' already exists.")
        cols_affected = [col]
        affected_records = 1
        if not req.preview_only:
            df = df.rename(columns={col: new_name})
        description = f"Renamed column '{col}' to '{new_name}'"

    elif op == "standardize_column_names":
        new_cols = []
        changed = 0
        for c in df.columns:
            clean = re.sub(r"[^a-zA-Z0-9]+", "_", str(c).strip().lower()).strip("_")
            clean = clean or "column"
            if clean != c:
                changed += 1
            # Deduplicate if collision
            base = clean
            idx = 1
            while clean in new_cols:
                clean = f"{base}_{idx}"
                idx += 1
            new_cols.append(clean)
        cols_affected = list(df.columns)
        affected_records = changed
        if not req.preview_only:
            df.columns = new_cols
        description = f"Standardized {changed} column names to snake_case"

    elif op == "trim_whitespace":
        target_cols = _validate_columns(df, req.columns, req.column)
        obj_cols = [c for c in target_cols if pd.api.types.is_object_dtype(df[c]) or pd.api.types.is_string_dtype(df[c])]
        changed_cells = 0
        for col in obj_cols:
            s = df[col].dropna().astype(str)
            trimmed = s.str.strip()
            changed_cells += int((s != trimmed).sum())
            if not req.preview_only:
                df[col] = df[col].apply(lambda v: v.strip() if isinstance(v, str) else v)
        cols_affected = obj_cols
        affected_records = changed_cells
        description = f"Trimmed whitespace in {changed_cells} cells"

    elif op == "normalize_text_case":
        target_cols = _validate_columns(df, req.columns, req.column)
        case_mode = req.text_case or "title"
        obj_cols = [c for c in target_cols if pd.api.types.is_object_dtype(df[c]) or pd.api.types.is_string_dtype(df[c])]
        if not obj_cols:
            raise HTTPException(status_code=400, detail="No text columns found for case normalization.")
        changed_cells = 0
        for col in obj_cols:
            s = df[col].dropna().astype(str)
            if case_mode == "lower":
                norm = s.str.strip().str.lower()
            elif case_mode == "upper":
                norm = s.str.strip().str.upper()
            else:
                norm = s.str.strip().str.title()
            changed_cells += int((s != norm).sum())
            if not req.preview_only:
                def _norm_val(v: Any) -> Any:
                    if not isinstance(v, str):
                        return v
                    sv = v.strip()
                    if case_mode == "lower":
                        return sv.lower()
                    if case_mode == "upper":
                        return sv.upper()
                    return sv.title()
                df[col] = df[col].apply(_norm_val)
        cols_affected = obj_cols
        affected_records = changed_cells
        description = f"Normalized text case ({case_mode}) across {changed_cells} cells"

    elif op == "replace_value":
        cols = _validate_columns(df, None, req.column)
        col = cols[0]
        if req.old_value is None or req.custom_value is None:
            raise HTTPException(status_code=400, detail="old_value and custom_value are required.")
        mask = df[col].astype(str) == str(req.old_value)
        affected_records = int(mask.sum())
        cols_affected = [col]
        if req.preview_only:
            preview_rows = df_to_records(df[mask], limit=25)
        else:
            df.loc[mask, col] = req.custom_value
        description = f"Replaced '{req.old_value}' with '{req.custom_value}' in '{col}' ({affected_records} records)"

    if req.preview_only:
        return CleaningResponse(
            preview_only=True,
            affected_records=affected_records,
            message=f"Preview: {description}",
            preview_rows=preview_rows or [],
            comparison=build_comparison(ds),
            history_entry=None,
        )

    after_snap = _summary_snapshot(df)
    entry = CleaningHistoryEntry(
        id=uuid.uuid4().hex[:10],
        operation=op,
        description=description,
        columns_affected=cols_affected,
        records_affected=affected_records,
        timestamp=datetime.now(timezone.utc).isoformat(),
        before_summary=before_snap,
        after_summary=after_snap,
    )
    storage_manager.push_undo_state(ds, entry)
    ds.current_df = df

    return CleaningResponse(
        preview_only=False,
        affected_records=affected_records,
        message=description,
        preview_rows=None,
        comparison=build_comparison(ds),
        history_entry=entry,
    )
