from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, Header, HTTPException, Query, UploadFile
from fastapi.responses import Response, StreamingResponse

from app.core.config import settings
from app.schemas.dataset import (
    CleaningOperationRequest,
    DatasetUploadResponse,
)
from app.services.cleaner import (
    build_comparison,
    execute_cleaning,
    get_duplicate_preview,
)
from app.services.csv_loader import load_uploaded_csv, parse_csv_bytes
from app.services.eda import (
    compute_bivariate,
    compute_correlations,
    compute_descriptive_statistics,
    compute_distributions,
    compute_outliers,
)
from app.services.gemini_service import gemini_service
from app.services.insights import generate_insights
from app.services.profiler import build_overview, compute_quality_score, profile_columns
from app.services.report_generator import generate_pdf_report
from app.services.storage import storage_manager
from app.utils.json_utils import df_to_records

router = APIRouter(prefix="/api")

SAMPLE_CATALOG = [
    {
        "id": "sales_data",
        "name": "Retail Sales Dataset",
        "filename": "sales_data.csv",
        "description": "37 rows of order transactions with missing prices, duplicate orders, inconsistent category casing, and unit outliers.",
    },
    {
        "id": "student_performance",
        "name": "Student Performance Dataset",
        "filename": "student_performance.csv",
        "description": "34 student records with missing scores, duplicate entries, mixed gender labels, and study-hour outliers.",
    },
    {
        "id": "employee_data",
        "name": "Employee HR Dataset",
        "filename": "employee_data.csv",
        "description": "31 employee records with missing salaries, duplicate rows, inconsistent department casing, and executive salary outliers.",
    },
]


@router.get("/health")
def health_check() -> Dict[str, str]:
    return {"status": "ok", "app": settings.APP_NAME}


@router.get("/samples")
def list_samples() -> Dict[str, Any]:
    return {"samples": SAMPLE_CATALOG}


@router.post("/samples/{sample_id}/load", response_model=DatasetUploadResponse)
def load_sample_dataset(
    sample_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> DatasetUploadResponse:
    match = next((s for s in SAMPLE_CATALOG if s["id"] == sample_id), None)
    if not match:
        raise HTTPException(status_code=404, detail="Sample dataset not found.")

    sample_path = Path(settings.SAMPLE_DATA_DIR) / match["filename"]
    if not sample_path.exists():
        raise HTTPException(
            status_code=500,
            detail=f"Sample dataset file not found at {sample_path}. Ensure sample_data is deployed with the backend service.",
        )

    try:
        raw_bytes = sample_path.read_bytes()
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to read sample dataset: {str(exc)}",
        )
    df, encoding, delimiter = parse_csv_bytes(raw_bytes, match["filename"])
    ds = storage_manager.create_dataset(
        df=df,
        filename=match["filename"],
        encoding=encoding,
        delimiter=delimiter,
        raw_bytes=raw_bytes,
        session_id=x_session_id,
    )
    return DatasetUploadResponse(
        dataset_id=ds.dataset_id,
        session_id=ds.session_id,
        filename=ds.filename,
        rows=len(df),
        columns=len(df.columns),
        encoding=encoding,
        delimiter=delimiter,
        message=f"Loaded sample dataset '{match['name']}'.",
    )


@router.post("/dataset/upload", response_model=DatasetUploadResponse)
async def upload_dataset(
    file: UploadFile = File(...),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> DatasetUploadResponse:
    # Check file size before processing (Vercel serverless has ~4-6 MB request limit)
    max_bytes = settings.max_upload_bytes
    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)
    if file_size > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=(
                f"File too large: {file_size / 1024 / 1024:.1f} MB. "
                f"Vercel serverless functions accept requests up to ~6 MB. "
                f"Please use a smaller CSV (under 5 MB) or upload via local development."
            ),
        )
    df, safe_name, encoding, delimiter, raw_bytes = await load_uploaded_csv(file)
    ds = storage_manager.create_dataset(
        df=df,
        filename=safe_name,
        encoding=encoding,
        delimiter=delimiter,
        raw_bytes=raw_bytes,
        session_id=x_session_id,
    )
    return DatasetUploadResponse(
        dataset_id=ds.dataset_id,
        session_id=ds.session_id,
        filename=ds.filename,
        rows=len(df),
        columns=len(df.columns),
        encoding=encoding,
        delimiter=delimiter,
        message="Dataset uploaded and profiled successfully.",
    )


@router.get("/dataset/{dataset_id}/overview")
def get_overview(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
):
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return build_overview(ds)


@router.get("/dataset/{dataset_id}/preview")
def get_preview(
    dataset_id: str,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    df = ds.current_df
    sliced = df.iloc[offset : offset + limit]
    return {
        "total_rows": int(len(df)),
        "total_columns": int(len(df.columns)),
        "columns": [str(c) for c in df.columns],
        "rows": df_to_records(sliced, limit=limit),
        "offset": offset,
        "limit": limit,
    }


@router.get("/dataset/{dataset_id}/columns")
def get_columns(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    profiles = profile_columns(ds.current_df)
    return {"columns": [p.model_dump() for p in profiles]}


@router.delete("/dataset/{dataset_id}")
def delete_dataset(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, str]:
    storage_manager.delete_dataset(dataset_id, x_session_id)
    return {"message": "Dataset deleted successfully."}


@router.get("/dataset/{dataset_id}/quality")
def get_quality(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
):
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return compute_quality_score(ds.current_df)


@router.get("/dataset/{dataset_id}/duplicates")
def get_duplicates(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return get_duplicate_preview(ds.current_df)


@router.post("/dataset/{dataset_id}/clean")
def clean_dataset(
    dataset_id: str,
    req: CleaningOperationRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
):
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return execute_cleaning(ds, req)


@router.get("/dataset/{dataset_id}/cleaning-history")
def get_cleaning_history(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return {
        "can_undo": len(ds.undo_stack) > 0,
        "history": [h.model_dump() for h in reversed(ds.history)],
        "comparison": build_comparison(ds).model_dump(),
    }


@router.post("/dataset/{dataset_id}/undo")
def undo_cleaning(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.undo(dataset_id, x_session_id)
    return {
        "message": "Reverted last cleaning operation.",
        "can_undo": len(ds.undo_stack) > 0,
        "comparison": build_comparison(ds).model_dump(),
    }


@router.get("/dataset/{dataset_id}/statistics")
def get_statistics(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return compute_descriptive_statistics(ds.current_df)


@router.get("/dataset/{dataset_id}/distributions")
def get_distributions(
    dataset_id: str,
    column: Optional[str] = Query(default=None),
    bins: int = Query(default=15, ge=5, le=50),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return compute_distributions(ds.current_df, column=column, bins=bins)


@router.get("/dataset/{dataset_id}/correlations")
def get_correlations(
    dataset_id: str,
    columns: Optional[str] = Query(default=None),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    col_list = [c.strip() for c in columns.split(",") if c.strip()] if columns else None
    return compute_correlations(ds.current_df, columns=col_list)


@router.get("/dataset/{dataset_id}/outliers")
def get_outliers(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return compute_outliers(ds.current_df)


@router.get("/dataset/{dataset_id}/bivariate")
def get_bivariate(
    dataset_id: str,
    col_x: str = Query(...),
    col_y: str = Query(...),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    return compute_bivariate(ds.current_df, col_x=col_x, col_y=col_y)


@router.get("/dataset/{dataset_id}/insights")
def get_insights(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    items = generate_insights(ds.current_df)
    return {"insights": [i.model_dump() for i in items]}


@router.get("/dataset/{dataset_id}/ai-insights")
def get_ai_insights(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Dict[str, Any]:
    """AI-powered insights via Google Gemini.

    The API key never leaves the backend. Pandas computes the real stats;
    Gemini interprets them.
    """
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    insights = gemini_service.generate_insights(ds.current_df, ds)
    return {
        "dataset_id": dataset_id,
        "insights": insights,
        "model": "gemini-1.5-flash",
        "available": gemini_service.is_available(),
    }


@router.post("/dataset/{dataset_id}/report")
def create_report(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Response:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    pdf_bytes = generate_pdf_report(ds)
    base_name = Path(ds.filename).stem
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{base_name}_edaninja_report.pdf"'
        },
    )


@router.get("/dataset/{dataset_id}/download/cleaned")
def download_cleaned_csv(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> StreamingResponse:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    csv_buf = io.StringIO()
    ds.current_df.to_csv(csv_buf, index=False)
    base_name = Path(ds.filename).stem
    return StreamingResponse(
        iter([csv_buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{base_name}_cleaned.csv"'},
    )


@router.get("/dataset/{dataset_id}/download/original")
def download_original_csv(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> StreamingResponse:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    csv_buf = io.StringIO()
    ds.original_df.to_csv(csv_buf, index=False)
    base_name = Path(ds.filename).stem
    return StreamingResponse(
        iter([csv_buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{base_name}_original.csv"'},
    )


@router.get("/dataset/{dataset_id}/export/json")
def export_analysis_json(
    dataset_id: str,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
) -> Response:
    ds = storage_manager.get_dataset(dataset_id, x_session_id)
    payload = {
        "overview": build_overview(ds).model_dump(),
        "quality": compute_quality_score(ds.current_df).model_dump(),
        "columns": [p.model_dump() for p in profile_columns(ds.current_df)],
        "statistics": compute_descriptive_statistics(ds.current_df),
        "correlations": compute_correlations(ds.current_df),
        "outliers": compute_outliers(ds.current_df),
        "insights": [i.model_dump() for i in generate_insights(ds.current_df)],
        "cleaning_history": [h.model_dump() for h in ds.history],
    }
    base_name = Path(ds.filename).stem
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{base_name}_analysis.json"'},
    )
