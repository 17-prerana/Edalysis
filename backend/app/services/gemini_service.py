from __future__ import annotations

from datetime import datetime, timezone

import google.generativeai as genai
import pandas as pd

from app.core.config import settings
from app.core.logging import logger
from app.services.eda import compute_correlations, compute_outliers
from app.services.profiler import build_overview, compute_quality_score
from app.services.storage import DatasetSession


class GeminiService:
    """Wrapper around Google Gemini that never exposes the API key to the frontend.

    Pandas/SciPy do the real math on the backend. Gemini only receives a compact
    text summary and returns human-readable insights.
    """

    def __init__(self) -> None:
        api_key = settings.GEMINI_API_KEY
        if not api_key:
            logger.warning(
                "GEMINI_API_KEY is not set. AI insights endpoint will return an error."
            )
            self.model = None
        else:
            genai.configure(api_key=api_key)
            self.model = genai.GenerativeModel("gemini-1.5-flash")

    def is_available(self) -> bool:
        return self.model is not None

    def build_data_summary(self, df: pd.DataFrame, ds: DatasetSession) -> str:
        """Build a compact text summary of the dataset for the LLM."""
        overview = build_overview(ds)
        quality = compute_quality_score(df)

        lines: list[str] = [
            f"Dataset: {overview.filename}",
            f"Rows: {overview.total_rows}, Columns: {overview.total_columns}",
            f"Total cells: {overview.total_cells}",
            f"Missing cells: {overview.missing_cells} "
            f"({(overview.missing_cells / max(overview.total_cells, 1)) * 100:.1f}%)",
            f"Duplicate rows: {overview.duplicate_rows}",
            f"Data quality score: {overview.data_quality_score}/100",
            f"Column types: {overview.type_counts}",
            "",
            "Column profiles:",
        ]

        for col in df.columns:
            s = df[col]
            non_null = s.dropna()
            missing_pct = round((len(s) - len(non_null)) / max(len(s), 1) * 100, 2)
            lines.append(
                f"- {col}: dtype={s.dtype}, missing={missing_pct}%, "
                f"unique={non_null.nunique()}"
            )

        # Top correlations (numerical only)
        try:
            corr = compute_correlations(df)
            top_pairs = corr.get("top_pairs", [])
            if top_pairs:
                lines.append("")
                lines.append("Top correlations (Pearson):")
                for pair in top_pairs[:5]:
                    lines.append(
                        f"  {pair['col_a']} vs {pair['col_b']}: {pair['pearson']}"
                    )
        except Exception:
            pass

        # Outlier flags
        try:
            outliers = compute_outliers(df)
            for col_result in outliers.get("columns", []):
                if col_result.get("iqr_outlier_count", 0) > 0:
                    lines.append(
                        f"  Outliers in {col_result['column']}: "
                        f"{col_result['iqr_outlier_count']} "
                        f"({col_result['iqr_outlier_pct']}%)"
                    )
        except Exception:
            pass

        return "\n".join(lines)

    def generate_insights(self, df: pd.DataFrame, ds: DatasetSession) -> str:
        """Ask Gemini for insights based on the backend-computed data summary."""
        if not self.is_available():
            return (
                "AI insights are unavailable. Set GEMINI_API_KEY in the backend .env "
                "and restart the server."
            )

        summary = self.build_data_summary(df, ds)

        prompt = f"""
You are an expert data analyst. Analyze the dataset summary below and provide
3-5 concise, actionable insights.

DATA SUMMARY:
{summary}

Rules:
- Be practical and concise. Use a short bulleted list.
- Do NOT invent numbers or statistics that are not shown above.
- Highlight data quality problems (missing values, duplicates, outliers, inconsistent types).
- Point out strong correlations and explicitly note that correlation is not causation.
- Suggest next cleaning or analysis steps where relevant.
"""

        try:
            response = self.model.generate_content(prompt)
            return response.text or "No insights were returned by the model."
        except Exception as exc:
            logger.exception("Gemini API error: %s", exc)
            return f"AI insights request failed: {exc}"


gemini_service = GeminiService()
