from __future__ import annotations

import math
from typing import Any, Dict, List
import numpy as np
import pandas as pd


def to_python_scalar(val: Any) -> Any:
    """Convert numpy/pandas scalars and NaN/Inf to JSON-safe Python types."""
    if val is None:
        return None
    if isinstance(val, (float, np.floating)):
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 6)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (bool, np.bool_)):
        return bool(val)
    if isinstance(val, (pd.Timestamp, np.datetime64)):
        if pd.isna(val):
            return None
        return str(val)
    if pd.isna(val):
        return None
    return str(val) if not isinstance(val, (str, int, float, bool)) else val


def df_to_records(df: pd.DataFrame, limit: int = 100) -> List[Dict[str, Any]]:
    """Convert a DataFrame slice into JSON-safe list of dicts."""
    subset = df.head(limit)
    records: List[Dict[str, Any]] = []
    for _, row in subset.iterrows():
        rec = {str(col): to_python_scalar(row[col]) for col in subset.columns}
        records.append(rec)
    return records
