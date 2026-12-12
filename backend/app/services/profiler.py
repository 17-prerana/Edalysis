from __future__ import annotations

from typing import Any, Dict, List, Literal, Tuple
import numpy as np
import pandas as pd

from app.schemas.dataset import ColumnProfile, DataQualityScore, DatasetOverview
from app.services.storage import DatasetSession
from app.utils.json_utils import to_python_scalar


def format_bytes(num_bytes: int) -> str:
    for unit in ["B", "KB", "MB", "GB"]:
        if num_bytes < 1024:
            return f"{num_bytes:.1f} {unit}"
        num_bytes /= 1024
    return f"{num_bytes:.1f} TB"


def detect_column_type(series: pd.Series) -> Literal["numerical", "categorical", "boolean", "datetime"]:
    if pd.api.types.is_bool_dtype(series):
        return "boolean"
    if pd.api.types.is_numeric_dtype(series):
        non_null = series.dropna()
        if len(non_null) > 0 and set(non_null.unique()).issubset({0, 1}):
            # Keep 0/1 numeric as numerical unless explicitly boolean, or check name
            return "numerical"
        return "numerical"
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime"

    non_null = series.dropna().astype(str).str.strip()
    if len(non_null) == 0:
        return "categorical"

    # Check boolean-like strings
    bool_tokens = {"true", "false", "yes", "no", "y", "n", "0", "1"}
    lower_unique = set(non_null.str.lower().unique())
    if len(lower_unique) <= 2 and lower_unique.issubset(bool_tokens):
        return "boolean"

    # Check datetime-like strings on a sample
    sample = non_null.head(50)
    try:
        parsed = pd.to_datetime(sample, errors="coerce", format="mixed")
        if parsed.notna().mean() >= 0.85:
            return "datetime"
    except Exception:
        pass

    return "categorical"


def compute_quality_score(df: pd.DataFrame) -> DataQualityScore:
    total_rows = len(df)
    total_cols = len(df.columns)
    total_cells = total_rows * total_cols

    if total_cells == 0 or total_rows == 0:
        return DataQualityScore(
            overall_score=0.0,
            completeness_score=0.0,
            uniqueness_score=0.0,
            validity_score=0.0,
            formula_note="Overall = 0.40 * Completeness + 0.30 * Uniqueness + 0.30 * Validity",
            disclaimer="This score is an indicative measure based on completeness, uniqueness, and basic validity heuristics—not a universal measure of domain accuracy.",
            issues_summary={},
        )

    missing_cells = int(df.isna().sum().sum())
    completeness = max(0.0, (1.0 - (missing_cells / total_cells)) * 100.0)

    duplicate_rows = int(df.duplicated().sum())
    uniqueness = max(0.0, (1.0 - (duplicate_rows / total_rows)) * 100.0)

    # Validity: penalize constant columns, columns with numeric-like strings, whitespace/casing inconsistencies, and extreme outlier rates
    penalty_points = 0.0
    constant_cols = 0
    inconsistent_cat_cols = 0
    mixed_type_cols = 0
    outlier_cols = 0

    for col in df.columns:
        s = df[col]
        non_null = s.dropna()
        if len(non_null) == 0:
            penalty_points += 5.0
            continue
        if non_null.nunique() <= 1:
            constant_cols += 1
            penalty_points += 4.0

        if pd.api.types.is_object_dtype(s) or pd.api.types.is_string_dtype(s):
            str_vals = non_null.astype(str)
            # Check leading/trailing whitespace or casing inconsistencies
            stripped_lower = str_vals.str.strip().str.lower()
            if stripped_lower.nunique() < str_vals.nunique():
                inconsistent_cat_cols += 1
                penalty_points += 4.0
            # Check if object column is mostly numeric strings
            numeric_converted = pd.to_numeric(str_vals.str.strip(), errors="coerce")
            if 0.5 <= numeric_converted.notna().mean() < 1.0:
                mixed_type_cols += 1
                penalty_points += 5.0
        elif pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            q1 = non_null.quantile(0.25)
            q3 = non_null.quantile(0.75)
            iqr = q3 - q1
            if iqr > 0:
                outliers = ((non_null < (q1 - 1.5 * iqr)) | (non_null > (q3 + 1.5 * iqr))).sum()
                if outliers / len(non_null) > 0.05:
                    outlier_cols += 1
                    penalty_points += 3.0

    validity = max(0.0, min(100.0, 100.0 - penalty_points))
    overall = round(0.40 * completeness + 0.30 * uniqueness + 0.30 * validity, 2)

    return DataQualityScore(
        overall_score=overall,
        completeness_score=round(completeness, 2),
        uniqueness_score=round(uniqueness, 2),
        validity_score=round(validity, 2),
        formula_note="Overall = 40% Completeness + 30% Uniqueness + 30% Validity",
        disclaimer=(
            "This Data Quality Score is an indicative heuristic measure reflecting missingness, "
            "duplicate rows, and structural consistency. It does not validate domain-specific business rules."
        ),
        issues_summary={
            "missing_cells": missing_cells,
            "duplicate_rows": duplicate_rows,
            "constant_columns": constant_cols,
            "inconsistent_categorical_columns": inconsistent_cat_cols,
            "mixed_type_columns": mixed_type_cols,
            "high_outlier_columns": outlier_cols,
        },
    )


def profile_columns(df: pd.DataFrame) -> List[ColumnProfile]:
    profiles: List[ColumnProfile] = []
    total_rows = len(df)

    for col in df.columns:
        s = df[col]
        detected = detect_column_type(s)
        non_null = s.dropna()
        non_null_count = int(len(non_null))
        null_count = int(total_rows - non_null_count)
        missing_pct = round((null_count / total_rows) * 100.0, 2) if total_rows > 0 else 0.0
        unique_count = int(non_null.nunique())
        dup_freq = int(non_null_count - unique_count)
        sample_values = [to_python_scalar(v) for v in non_null.head(5).tolist()]
        flags: List[str] = []

        if missing_pct >= 20.0:
            flags.append("high_missing")
        if unique_count <= 1 and non_null_count > 0:
            flags.append("constant_column")
        if detected == "categorical" and total_rows > 10 and unique_count / max(non_null_count, 1) > 0.85:
            flags.append("high_cardinality")

        profile_kwargs: Dict[str, Any] = {
            "name": str(col),
            "detected_type": detected,
            "pandas_dtype": str(s.dtype),
            "non_null_count": non_null_count,
            "null_count": null_count,
            "missing_pct": missing_pct,
            "unique_count": unique_count,
            "duplicate_frequency": dup_freq,
            "sample_values": sample_values,
            "flags": flags,
        }

        if detected == "numerical" and non_null_count > 0:
            num_s = pd.to_numeric(non_null, errors="coerce").dropna()
            if len(num_s) > 0:
                q25 = float(num_s.quantile(0.25))
                q50 = float(num_s.quantile(0.50))
                q75 = float(num_s.quantile(0.75))
                iqr = q75 - q25
                mode_series = num_s.mode()
                mode_val = to_python_scalar(mode_series.iloc[0]) if len(mode_series) > 0 else None

                if iqr > 0:
                    outlier_count = int(((num_s < q25 - 1.5 * iqr) | (num_s > q75 + 1.5 * iqr)).sum())
                    if outlier_count > 0:
                        flags.append("potential_outliers")

                profile_kwargs.update(
                    {
                        "mean": to_python_scalar(num_s.mean()),
                        "median": to_python_scalar(q50),
                        "mode": mode_val,
                        "min_val": to_python_scalar(num_s.min()),
                        "max_val": to_python_scalar(num_s.max()),
                        "std": to_python_scalar(num_s.std()) if len(num_s) > 1 else 0.0,
                        "variance": to_python_scalar(num_s.var()) if len(num_s) > 1 else 0.0,
                        "q25": to_python_scalar(q25),
                        "q50": to_python_scalar(q50),
                        "q75": to_python_scalar(q75),
                        "iqr": to_python_scalar(iqr),
                        "skewness": to_python_scalar(num_s.skew()) if len(num_s) > 2 else 0.0,
                        "kurtosis": to_python_scalar(num_s.kurt()) if len(num_s) > 3 else 0.0,
                    }
                )
        elif non_null_count > 0:
            vc = non_null.astype(str).value_counts()
            most_freq = vc.index[0]
            most_freq_cnt = int(vc.iloc[0])
            least_freq = vc.index[-1]
            least_freq_cnt = int(vc.iloc[-1])
            top_cats = [
                {
                    "value": str(idx),
                    "count": int(cnt),
                    "percentage": round((int(cnt) / non_null_count) * 100.0, 2),
                }
                for idx, cnt in vc.head(10).items()
            ]
            # Check casing/whitespace inconsistency
            str_vals = non_null.astype(str)
            if str_vals.str.strip().str.lower().nunique() < str_vals.nunique():
                flags.append("inconsistent_labels")
            # Check if numeric stored as string
            if detected == "categorical":
                num_check = pd.to_numeric(str_vals.str.strip(), errors="coerce")
                if num_check.notna().mean() >= 0.8:
                    flags.append("potential_numeric_type")

            profile_kwargs.update(
                {
                    "most_frequent": most_freq,
                    "most_frequent_count": most_freq_cnt,
                    "least_frequent": least_freq,
                    "least_frequent_count": least_freq_cnt,
                    "cardinality": unique_count,
                    "top_categories": top_cats,
                }
            )

        profiles.append(ColumnProfile(**profile_kwargs))
    return profiles


def build_overview(ds: DatasetSession) -> DatasetOverview:
    df = ds.current_df
    total_rows = int(len(df))
    total_cols = int(len(df.columns))
    total_cells = total_rows * total_cols
    mem_bytes = int(df.memory_usage(deep=True).sum())
    dup_rows = int(df.duplicated().sum())
    missing_cells = int(df.isna().sum().sum())
    completeness = round((1.0 - (missing_cells / total_cells)) * 100.0, 2) if total_cells > 0 else 0.0
    quality = compute_quality_score(df)

    type_counts: Dict[str, int] = {"numerical": 0, "categorical": 0, "boolean": 0, "datetime": 0}
    for col in df.columns:
        t = detect_column_type(df[col])
        type_counts[t] = type_counts.get(t, 0) + 1

    return DatasetOverview(
        dataset_id=ds.dataset_id,
        filename=ds.filename,
        total_rows=total_rows,
        total_columns=total_cols,
        total_cells=total_cells,
        memory_usage_bytes=mem_bytes,
        memory_usage_readable=format_bytes(mem_bytes),
        duplicate_rows=dup_rows,
        missing_cells=missing_cells,
        completeness_pct=completeness,
        data_quality_score=quality.overall_score,
        type_counts=type_counts,
        encoding=ds.encoding,
        delimiter=ds.delimiter,
        created_at=ds.created_at.isoformat(),
        updated_at=ds.updated_at.isoformat(),
    )
