from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import List

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.services.cleaner import build_comparison
from app.services.eda import compute_descriptive_statistics
from app.services.insights import generate_insights
from app.services.profiler import build_overview, compute_quality_score, detect_column_type, profile_columns
from app.services.storage import DatasetSession


def _make_chart_missing(df: pd.DataFrame) -> io.BytesIO:
    buf = io.BytesIO()
    missing = df.isna().sum()
    missing = missing[missing > 0].sort_values(ascending=True)
    fig, ax = plt.subplots(figsize=(6.5, 3.2), dpi=150)
    if len(missing) == 0:
        ax.text(0.5, 0.5, "No Missing Values Detected", ha="center", va="center", fontsize=12, color="#16a34a", fontweight="bold")
        ax.axis("off")
    else:
        missing.tail(12).plot(kind="barh", ax=ax, color="#3b82f6", edgecolor="none")
        ax.set_title("Missing Values by Column", fontsize=11, fontweight="bold", color="#0f172a")
        ax.set_xlabel("Missing Count", fontsize=9)
        ax.grid(axis="x", linestyle="--", alpha=0.4)
    plt.tight_layout()
    fig.savefig(buf, format="png")
    plt.close(fig)
    buf.seek(0)
    return buf


def _make_chart_distributions(df: pd.DataFrame) -> io.BytesIO:
    buf = io.BytesIO()
    num_cols = [c for c in df.columns if detect_column_type(df[c]) == "numerical"][:4]
    if not num_cols:
        fig, ax = plt.subplots(figsize=(6.5, 2.5), dpi=150)
        ax.text(0.5, 0.5, "No Numerical Columns for Distribution Plot", ha="center", va="center", fontsize=11, color="#64748b")
        ax.axis("off")
    else:
        cols_n = min(2, len(num_cols))
        rows_n = (len(num_cols) + 1) // 2
        fig, axes = plt.subplots(rows_n, cols_n, figsize=(6.5, 2.6 * rows_n), dpi=150)
        axes_arr = np.atleast_1d(axes).flatten()
        for idx, col in enumerate(num_cols):
            s = pd.to_numeric(df[col], errors="coerce").dropna()
            axes_arr[idx].hist(s, bins=15, color="#6366f1", alpha=0.85, edgecolor="#ffffff")
            axes_arr[idx].set_title(str(col)[:24], fontsize=9, fontweight="bold")
            axes_arr[idx].grid(axis="y", linestyle="--", alpha=0.3)
        for j in range(len(num_cols), len(axes_arr)):
            axes_arr[j].axis("off")
    plt.tight_layout()
    fig.savefig(buf, format="png")
    plt.close(fig)
    buf.seek(0)
    return buf


def _make_chart_correlation(df: pd.DataFrame) -> io.BytesIO:
    buf = io.BytesIO()
    num_cols = [c for c in df.columns if detect_column_type(df[c]) == "numerical"][:10]
    fig, ax = plt.subplots(figsize=(6.5, 4.0), dpi=150)
    if len(num_cols) < 2:
        ax.text(0.5, 0.5, "Need >= 2 Numerical Columns for Correlation Heatmap", ha="center", va="center", fontsize=11, color="#64748b")
        ax.axis("off")
    else:
        corr = df[num_cols].apply(pd.to_numeric, errors="coerce").corr()
        im = ax.imshow(corr, cmap="coolwarm", vmin=-1, vmax=1, aspect="auto")
        ax.set_xticks(range(len(num_cols)))
        ax.set_yticks(range(len(num_cols)))
        ax.set_xticklabels([str(c)[:12] for c in num_cols], rotation=35, ha="right", fontsize=7)
        ax.set_yticklabels([str(c)[:12] for c in num_cols], fontsize=7)
        if len(num_cols) <= 8:
            for i in range(len(num_cols)):
                for j in range(len(num_cols)):
                    ax.text(j, i, f"{corr.iloc[i, j]:.2f}", ha="center", va="center", fontsize=6, color="black")
        fig.colorbar(im, ax=ax, shrink=0.8)
        ax.set_title("Pearson Correlation Heatmap", fontsize=11, fontweight="bold", color="#0f172a")
        plt.xticks(rotation=35, ha="right", fontsize=8)
        plt.yticks(fontsize=8)
    plt.tight_layout()
    fig.savefig(buf, format="png")
    plt.close(fig)
    buf.seek(0)
    return buf


def _make_chart_boxplot(df: pd.DataFrame) -> io.BytesIO:
    buf = io.BytesIO()
    num_cols = [c for c in df.columns if detect_column_type(df[c]) == "numerical"][:6]
    fig, ax = plt.subplots(figsize=(6.5, 3.0), dpi=150)
    if not num_cols:
        ax.text(0.5, 0.5, "No Numerical Columns for Outlier Boxplot", ha="center", va="center", fontsize=11, color="#64748b")
        ax.axis("off")
    else:
        # Z-score normalize for visual comparison on one axis
        norm_data = []
        labels = []
        for c in num_cols:
            s = pd.to_numeric(df[c], errors="coerce").dropna()
            if len(s) > 1 and s.std() > 0:
                norm_data.append(((s - s.mean()) / s.std()).values)
                labels.append(str(c)[:16])
        if norm_data:
            ax.boxplot(norm_data, tick_labels=labels, patch_artist=True, boxprops=dict(facecolor="#3b82f6", alpha=0.6))
            ax.set_title("Standardized Outlier Distribution (Z-Score Normalized)", fontsize=10, fontweight="bold")
            ax.set_ylabel("Z-Score", fontsize=9)
            ax.grid(axis="y", linestyle="--", alpha=0.4)
            plt.xticks(rotation=20, ha="right", fontsize=8)
        else:
            ax.text(0.5, 0.5, "Insufficient Variance for Boxplot", ha="center", va="center", fontsize=11)
            ax.axis("off")
    plt.tight_layout()
    fig.savefig(buf, format="png")
    plt.close(fig)
    buf.seek(0)
    return buf


def _add_page_number(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.drawString(0.65 * inch, 0.45 * inch, "EDANinja — Automated Exploratory Data Analysis Report")
    canvas.drawRightString(A4[0] - 0.65 * inch, 0.45 * inch, f"Page {doc.page}")
    canvas.restoreState()


def generate_pdf_report(ds: DatasetSession) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.7 * inch,
        title=f"EDANinja Report - {ds.filename}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CoverTitle",
        parent=styles["Title"],
        fontSize=26,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=10,
    )
    subtitle_style = ParagraphStyle(
        "CoverSub",
        parent=styles["Normal"],
        fontSize=12,
        textColor=colors.HexColor("#3b82f6"),
        spaceAfter=20,
    )
    h1_style = ParagraphStyle(
        "SectionH1",
        parent=styles["Heading1"],
        fontSize=15,
        textColor=colors.HexColor("#1e293b"),
        spaceBefore=12,
        spaceAfter=8,
    )
    body_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#334155"),
        spaceAfter=6,
    )
    small_style = ParagraphStyle(
        "Small",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor("#475569"),
    )

    df = ds.current_df
    overview = build_overview(ds)
    quality = compute_quality_score(df)
    profiles = profile_columns(df)
    comparison = build_comparison(ds)
    stats = compute_descriptive_statistics(df)
    insights = generate_insights(df)

    story: List = []

    # --- COVER PAGE ---
    story.append(Spacer(1, 1.4 * inch))
    story.append(Paragraph("EDANinja", title_style))
    story.append(Paragraph("Master your data. From raw data to meaningful insights.", subtitle_style))
    story.append(Spacer(1, 0.3 * inch))

    cover_meta = [
        ["Dataset Name", ds.filename],
        ["Generated On (UTC)", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")],
        ["Dimensions", f"{overview.total_rows:,} rows × {overview.total_columns} columns"],
        ["Memory Footprint", overview.memory_usage_readable],
        ["Data Quality Score (Indicative)", f"{quality.overall_score:.1f} / 100"],
        ["Cleaning Operations Applied", str(len(ds.history))],
    ]
    cover_tbl = Table(cover_meta, colWidths=[2.3 * inch, 4.2 * inch])
    cover_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(cover_tbl)
    story.append(Spacer(1, 0.5 * inch))
    story.append(Paragraph(quality.disclaimer, small_style))
    story.append(PageBreak())

    # --- SECTION 1: EXECUTIVE SUMMARY ---
    story.append(Paragraph("1. Executive Summary", h1_style))
    story.append(
        Paragraph(
            f"The dataset <b>{ds.filename}</b> currently contains <b>{overview.total_rows:,}</b> records across "
            f"<b>{overview.total_columns}</b> columns ({overview.total_cells:,} total cells). "
            f"Overall completeness is <b>{overview.completeness_pct:.1f}%</b> with <b>{overview.missing_cells:,}</b> missing cells "
            f"and <b>{overview.duplicate_rows:,}</b> duplicate rows.",
            body_style,
        )
    )
    q_data = [
        ["Metric", "Score", "Notes"],
        ["Overall Quality (Indicative)", f"{quality.overall_score:.1f}%", quality.formula_note],
        ["Completeness", f"{quality.completeness_score:.1f}%", f"{overview.missing_cells:,} missing cells"],
        ["Uniqueness", f"{quality.uniqueness_score:.1f}%", f"{overview.duplicate_rows:,} duplicate rows"],
        ["Validity", f"{quality.validity_score:.1f}%", "Structural & formatting consistency"],
    ]
    q_tbl = Table(q_data, colWidths=[2.0 * inch, 1.2 * inch, 3.3 * inch])
    q_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(q_tbl)
    story.append(Spacer(1, 0.18 * inch))

    # --- SECTION 2: DATASET PROFILE ---
    story.append(Paragraph("2. Dataset Profile", h1_style))
    prof_rows = [["Column", "Type", "Non-Null", "Missing %", "Unique", "Flags"]]
    for p in profiles[:30]:
        prof_rows.append(
            [
                p.name[:22],
                p.detected_type,
                str(p.non_null_count),
                f"{p.missing_pct:.1f}%",
                str(p.unique_count),
                ", ".join(p.flags[:2]) if p.flags else "OK",
            ]
        )
    prof_tbl = Table(prof_rows, colWidths=[1.6 * inch, 0.9 * inch, 0.8 * inch, 0.8 * inch, 0.7 * inch, 1.7 * inch])
    prof_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(prof_tbl)
    story.append(Spacer(1, 0.18 * inch))

    # --- SECTION 3: DATA CLEANING SUMMARY ---
    story.append(Paragraph("3. Data Cleaning Summary", h1_style))
    comp_rows = [
        ["Metric", "Original", "Current", "Delta"],
        ["Rows", str(comparison.original_rows), str(comparison.current_rows), str(comparison.current_rows - comparison.original_rows)],
        ["Columns", str(comparison.original_columns), str(comparison.current_columns), str(comparison.current_columns - comparison.original_columns)],
        ["Missing Cells", str(comparison.original_missing), str(comparison.current_missing), str(comparison.current_missing - comparison.original_missing)],
        ["Duplicate Rows", str(comparison.original_duplicates), str(comparison.current_duplicates), str(comparison.current_duplicates - comparison.original_duplicates)],
        ["Quality Score", f"{comparison.original_quality_score:.1f}%", f"{comparison.current_quality_score:.1f}%", f"{comparison.quality_improvement:+.1f}%"],
    ]
    comp_tbl = Table(comp_rows, colWidths=[2.0 * inch, 1.5 * inch, 1.5 * inch, 1.5 * inch])
    comp_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(comp_tbl)
    if ds.history:
        story.append(Spacer(1, 0.1 * inch))
        for h in ds.history[-10:]:
            story.append(Paragraph(f"• <b>{h.operation}</b>: {h.description}", small_style))
    else:
        story.append(Spacer(1, 0.08 * inch))
        story.append(Paragraph("No cleaning operations have been applied yet.", body_style))

    story.append(PageBreak())

    # --- SECTION 4: STATISTICAL ANALYSIS ---
    story.append(Paragraph("4. Statistical Analysis", h1_style))
    if stats["numerical"]:
        num_rows = [["Column", "Mean", "Median", "Std Dev", "Min", "Max", "Skew"]]
        for n in stats["numerical"][:20]:
            num_rows.append(
                [
                    n["column"][:18],
                    f"{n['mean']:.2f}" if n["mean"] is not None else "-",
                    f"{n['median']:.2f}" if n["median"] is not None else "-",
                    f"{n['std']:.2f}" if n["std"] is not None else "-",
                    f"{n['min']:.2f}" if n["min"] is not None else "-",
                    f"{n['max']:.2f}" if n["max"] is not None else "-",
                    f"{n['skewness']:.2f}" if n["skewness"] is not None else "-",
                ]
            )
        num_tbl = Table(num_rows, colWidths=[1.5 * inch, 0.85 * inch, 0.85 * inch, 0.85 * inch, 0.8 * inch, 0.85 * inch, 0.8 * inch])
        num_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(num_tbl)
    else:
        story.append(Paragraph("No numerical columns available for descriptive statistics.", body_style))

    story.append(Spacer(1, 0.18 * inch))

    # --- SECTION 5: VISUAL EXPLORATORY ANALYSIS ---
    story.append(Paragraph("5. Visual Exploratory Analysis", h1_style))
    for chart_buf, width_in, height_in in [
        (_make_chart_missing(df), 6.2, 3.0),
        (_make_chart_distributions(df), 6.2, 3.4),
        (_make_chart_correlation(df), 6.2, 3.7),
        (_make_chart_boxplot(df), 6.2, 2.8),
    ]:
        story.append(Image(chart_buf, width=width_in * inch, height=height_in * inch))
        story.append(Spacer(1, 0.12 * inch))

    story.append(PageBreak())

    # --- SECTION 6: KEY INSIGHTS ---
    story.append(Paragraph("6. Key Automated Insights", h1_style))
    if insights:
        for ins in insights[:12]:
            story.append(
                Paragraph(
                    f"<b>[{ins.severity.upper()}] {ins.title}</b> ({ins.supporting_value})<br/>"
                    f"{ins.explanation}<br/><i>Recommendation: {ins.recommendation}</i>",
                    body_style,
                )
            )
            story.append(Spacer(1, 0.06 * inch))
    else:
        story.append(Paragraph("No major data quality anomalies or strong linear correlations detected.", body_style))

    # --- SECTION 7: CONCLUSION ---
    story.append(Spacer(1, 0.15 * inch))
    story.append(Paragraph("7. Conclusion & Next Steps", h1_style))
    story.append(
        Paragraph(
            f"The dataset <b>{ds.filename}</b> achieves an indicative Data Quality Score of <b>{quality.overall_score:.1f}/100</b>. "
            "Before using this data for predictive modeling or executive reporting, review any remaining high-severity insights, "
            "verify outlier handling decisions against domain knowledge, and export the cleaned CSV from EDANinja.",
            body_style,
        )
    )

    doc.build(story, onFirstPage=_add_page_number, onLaterPages=_add_page_number)
    buf.seek(0)
    return buf.read()
