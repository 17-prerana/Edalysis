from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class DatasetUploadResponse(BaseModel):
    dataset_id: str
    session_id: str
    filename: str
    rows: int
    columns: int
    encoding: str
    delimiter: str
    message: str


class DatasetOverview(BaseModel):
    dataset_id: str
    filename: str
    total_rows: int
    total_columns: int
    total_cells: int
    memory_usage_bytes: int
    memory_usage_readable: str
    duplicate_rows: int
    missing_cells: int
    completeness_pct: float
    data_quality_score: float
    type_counts: Dict[str, int]
    encoding: str
    delimiter: str
    created_at: str
    updated_at: str


class ColumnProfile(BaseModel):
    name: str
    detected_type: Literal["numerical", "categorical", "boolean", "datetime"]
    pandas_dtype: str
    non_null_count: int
    null_count: int
    missing_pct: float
    unique_count: int
    duplicate_frequency: int
    sample_values: List[Any]
    # Numerical stats
    mean: Optional[float] = None
    median: Optional[float] = None
    mode: Optional[Any] = None
    min_val: Optional[Any] = None
    max_val: Optional[Any] = None
    std: Optional[float] = None
    variance: Optional[float] = None
    q25: Optional[float] = None
    q50: Optional[float] = None
    q75: Optional[float] = None
    iqr: Optional[float] = None
    skewness: Optional[float] = None
    kurtosis: Optional[float] = None
    # Categorical stats
    most_frequent: Optional[Any] = None
    most_frequent_count: Optional[int] = None
    least_frequent: Optional[Any] = None
    least_frequent_count: Optional[int] = None
    cardinality: Optional[int] = None
    top_categories: Optional[List[Dict[str, Any]]] = None
    # Flags
    flags: List[str] = Field(default_factory=list)


class DataQualityScore(BaseModel):
    overall_score: float
    completeness_score: float
    uniqueness_score: float
    validity_score: float
    formula_note: str
    disclaimer: str
    issues_summary: Dict[str, Any]


class CleaningOperationRequest(BaseModel):
    operation: Literal[
        "drop_missing_rows",
        "drop_missing_columns",
        "fill_missing_mean",
        "fill_missing_median",
        "fill_missing_mode",
        "fill_missing_custom",
        "remove_duplicates",
        "convert_type",
        "remove_outliers_iqr",
        "remove_outliers_zscore",
        "cap_outliers_iqr",
        "drop_columns",
        "rename_column",
        "standardize_column_names",
        "trim_whitespace",
        "normalize_text_case",
        "replace_value",
    ]
    columns: Optional[List[str]] = None
    column: Optional[str] = None
    custom_value: Optional[Any] = None
    target_type: Optional[Literal["int", "float", "string", "boolean", "datetime"]] = None
    new_name: Optional[str] = None
    text_case: Optional[Literal["lower", "upper", "title"]] = None
    old_value: Optional[Any] = None
    threshold: Optional[float] = None
    preview_only: bool = False


class CleaningHistoryEntry(BaseModel):
    id: str
    operation: str
    description: str
    columns_affected: List[str]
    records_affected: int
    timestamp: str
    before_summary: Dict[str, Any]
    after_summary: Dict[str, Any]


class CleaningComparison(BaseModel):
    original_rows: int
    current_rows: int
    original_columns: int
    current_columns: int
    original_missing: int
    current_missing: int
    original_duplicates: int
    current_duplicates: int
    original_quality_score: float
    current_quality_score: float
    quality_improvement: float


class CleaningResponse(BaseModel):
    preview_only: bool
    affected_records: int
    message: str
    preview_rows: Optional[List[Dict[str, Any]]] = None
    comparison: CleaningComparison
    history_entry: Optional[CleaningHistoryEntry] = None


class InsightItem(BaseModel):
    id: str
    title: str
    explanation: str
    columns: List[str]
    supporting_value: str
    severity: Literal["high", "medium", "low", "info"]
    category: str
    recommendation: str
