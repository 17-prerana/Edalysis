from __future__ import annotations

import io
import json
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _upload_sample_csv(csv_text: str, filename: str = "test.csv", session_id: str = "sess_a"):
    return client.post(
        "/api/dataset/upload",
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        headers={"X-Session-Id": session_id},
    )


def test_health_and_samples():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    samples_res = client.get("/api/samples")
    assert samples_res.status_code == 200
    ids = [s["id"] for s in samples_res.json()["samples"]]
    assert "sales_data" in ids
    assert "student_performance" in ids
    assert "employee_data" in ids


def test_invalid_file_rejection():
    res = client.post(
        "/api/dataset/upload",
        files={"file": ("malware.txt", b"hello world", "text/plain")},
        headers={"X-Session-Id": "sess_invalid"},
    )
    assert res.status_code == 400
    assert "Only .csv files" in res.json()["detail"]

    empty_res = _upload_sample_csv("   ", filename="empty.csv")
    assert empty_res.status_code == 400


def test_dataset_isolation():
    csv_data = "a,b\n1,2\n3,4\n"
    up = _upload_sample_csv(csv_data, session_id="owner_session")
    assert up.status_code == 200
    did = up.json()["dataset_id"]

    # Owner can access
    ok = client.get(f"/api/dataset/{did}/overview", headers={"X-Session-Id": "owner_session"})
    assert ok.status_code == 200

    # Another session is denied
    denied = client.get(f"/api/dataset/{did}/overview", headers={"X-Session-Id": "other_session"})
    assert denied.status_code == 403


def test_end_to_end_workflow_with_sample_dataset():
    # 1. Load sample CSV
    load_res = client.post("/api/samples/sales_data/load", headers={"X-Session-Id": "e2e_sess"})
    assert load_res.status_code == 200
    did = load_res.json()["dataset_id"]
    headers = {"X-Session-Id": "e2e_sess"}

    # 2. Inspect overview, preview, columns, quality
    ov = client.get(f"/api/dataset/{did}/overview", headers=headers).json()
    assert ov["total_rows"] > 30
    assert ov["missing_cells"] > 0
    assert ov["duplicate_rows"] > 0

    prev = client.get(f"/api/dataset/{did}/preview", headers=headers).json()
    assert len(prev["rows"]) == ov["total_rows"]

    cols = client.get(f"/api/dataset/{did}/columns", headers=headers).json()["columns"]
    assert any(c["name"] == "revenue" for c in cols)

    qual_before = client.get(f"/api/dataset/{did}/quality", headers=headers).json()
    assert 0 < qual_before["overall_score"] < 100

    # 3. Preview missing value cleaning
    preview_clean = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "fill_missing_median", "column": "unit_price", "preview_only": True},
        headers=headers,
    )
    assert preview_clean.status_code == 200
    assert preview_clean.json()["preview_only"] is True
    assert preview_clean.json()["affected_records"] > 0

    # 4. Apply cleaning: remove duplicates, fill missing, normalize text, cap outliers
    r1 = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "remove_duplicates"},
        headers=headers,
    )
    assert r1.status_code == 200
    assert r1.json()["affected_records"] > 0

    r2 = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "fill_missing_median", "column": "unit_price"},
        headers=headers,
    )
    assert r2.status_code == 200

    r3 = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "normalize_text_case", "column": "category", "text_case": "title"},
        headers=headers,
    )
    assert r3.status_code == 200

    r4 = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "cap_outliers_iqr", "column": "units_sold"},
        headers=headers,
    )
    assert r4.status_code == 200

    # Check history & undo
    hist = client.get(f"/api/dataset/{did}/cleaning-history", headers=headers).json()
    assert len(hist["history"]) == 4
    assert hist["can_undo"] is True

    # 5. Verify updated statistics & quality
    ov_after = client.get(f"/api/dataset/{did}/overview", headers=headers).json()
    assert ov_after["duplicate_rows"] == 0
    assert ov_after["data_quality_score"] > qual_before["overall_score"]

    # 6. EDA endpoints
    stats = client.get(f"/api/dataset/{did}/statistics", headers=headers).json()
    assert len(stats["numerical"]) >= 3

    dists = client.get(f"/api/dataset/{did}/distributions", headers=headers).json()
    assert len(dists["numerical"]) >= 3

    corrs = client.get(f"/api/dataset/{did}/correlations", headers=headers).json()
    assert len(corrs["columns"]) >= 3

    outs = client.get(f"/api/dataset/{did}/outliers", headers=headers).json()
    assert len(outs["columns"]) >= 3

    biv = client.get(
        f"/api/dataset/{did}/bivariate",
        params={"col_x": "units_sold", "col_y": "revenue"},
        headers=headers,
    ).json()
    assert biv["mode"] == "num_num"

    # 7. Automated Insights
    ins = client.get(f"/api/dataset/{did}/insights", headers=headers).json()
    assert isinstance(ins["insights"], list)

    # 8. Generate PDF report
    pdf_res = client.post(f"/api/dataset/{did}/report", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:5] == b"%PDF-"
    assert len(pdf_res.content) > 5000

    # 9. Download cleaned CSV & verify
    csv_res = client.get(f"/api/dataset/{did}/download/cleaned", headers=headers)
    assert csv_res.status_code == 200
    cleaned_df = pd.read_csv(io.StringIO(csv_res.text))
    assert len(cleaned_df) == ov_after["total_rows"]
    assert cleaned_df.duplicated().sum() == 0

    # 10. JSON Export
    json_res = client.get(f"/api/dataset/{did}/export/json", headers=headers)
    assert json_res.status_code == 200
    exported = json.loads(json_res.text)
    assert "overview" in exported and "insights" in exported


def test_type_conversion_and_undo():
    csv_data = "id,score,active\n1,85,yes\n2,90,no\n3,95,yes\n"
    up = _upload_sample_csv(csv_data, session_id="type_sess")
    did = up.json()["dataset_id"]
    headers = {"X-Session-Id": "type_sess"}

    conv = client.post(
        f"/api/dataset/{did}/clean",
        json={"operation": "convert_type", "column": "active", "target_type": "boolean"},
        headers=headers,
    )
    assert conv.status_code == 200

    undo = client.post(f"/api/dataset/{did}/undo", headers=headers)
    assert undo.status_code == 200
    assert undo.json()["can_undo"] is False
