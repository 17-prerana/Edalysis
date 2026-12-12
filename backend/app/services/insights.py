from __future__ import annotations

import uuid
from typing import List

import numpy as np
import pandas as pd

from app.schemas.dataset import InsightItem
from app.services.profiler import detect_column_type


def generate_insights(df: pd.DataFrame) -> List[InsightItem]:
    insights: List[InsightItem] = []
    total_rows = len(df)
    if total_rows == 0 or len(df.columns) == 0:
        return insights

    # 1. Missing values
    missing_rates = (df.isna().sum() / total_rows * 100.0).sort_values(ascending=False)
    for col, pct in missing_rates.items():
        if pct >= 20.0:
            insights.append(
                InsightItem(
                    id=uuid.uuid4().hex[:8],
                    title="High Missing Data Detected",
                    explanation=f"The column '{col}' is missing values in {pct:.1f}% of records ({int(df[col].isna().sum())} rows).",
                    columns=[str(col)],
                    supporting_value=f"{pct:.1f}% missing",
                    severity="high",
                    category="Data Quality",
                    recommendation="Consider median/mode imputation if missingness is random, or drop the column if >50% is missing.",
                )
            )
        elif pct > 0:
            insights.append(
                InsightItem(
                    id=uuid.uuid4().hex[:8],
                    title="Missing Values Present",
                    explanation=f"The column '{col}' has {int(df[col].isna().sum())} missing values ({pct:.1f}% of records).",
                    columns=[str(col)],
                    supporting_value=f"{pct:.1f}% missing",
                    severity="low",
                    category="Data Quality",
                    recommendation="Impute missing values or remove affected rows before downstream modeling.",
                )
            )

    # 2. Duplicate rows
    dup_count = int(df.duplicated().sum())
    if dup_count > 0:
        dup_pct = dup_count / total_rows * 100.0
        insights.append(
            InsightItem(
                id=uuid.uuid4().hex[:8],
                title="Duplicate Rows Detected",
                explanation=f"Found {dup_count} exact duplicate row(s) ({dup_pct:.1f}% of total records), which can bias aggregates and distributions.",
                columns=list(df.columns[:5]),
                supporting_value=f"{dup_count} duplicate rows",
                severity="high" if dup_pct >= 5.0 else "medium",
                category="Data Quality",
                recommendation="Review duplicate records in Data Cleaning and remove exact duplicates if unintended.",
            )
        )

    # 3. Constant columns & High cardinality & Inconsistent casing
    for col in df.columns:
        non_null = df[col].dropna()
        if len(non_null) == 0:
            continue
        if non_null.nunique() <= 1:
            insights.append(
                InsightItem(
                    id=uuid.uuid4().hex[:8],
                    title="Constant Column Detected",
                    explanation=f"The column '{col}' contains only a single unique value across all non-null rows, providing zero variance.",
                    columns=[str(col)],
                    supporting_value="1 unique value",
                    severity="medium",
                    category="Redundancy",
                    recommendation="Consider dropping this column as it carries no predictive or analytical variance.",
                )
            )

        col_type = detect_column_type(df[col])
        if col_type == "categorical":
            str_vals = non_null.astype(str)
            if str_vals.str.strip().str.lower().nunique() < str_vals.nunique():
                insights.append(
                    InsightItem(
                        id=uuid.uuid4().hex[:8],
                        title="Inconsistent Category Formatting",
                        explanation=f"The column '{col}' has categories that differ only by casing or whitespace (e.g., 'Electronics' vs 'electronics').",
                        columns=[str(col)],
                        supporting_value=f"{str_vals.nunique()} raw vs {str_vals.str.strip().str.lower().nunique()} normalized",
                        severity="medium",
                        category="Consistency",
                        recommendation="Use Trim Whitespace and Normalize Text Case in Data Cleaning to unify category labels.",
                    )
                )

            vc = str_vals.value_counts(normalize=True)
            if len(vc) >= 2 and vc.iloc[0] >= 0.80:
                insights.append(
                    InsightItem(
                        id=uuid.uuid4().hex[:8],
                        title="Highly Imbalanced Categorical Column",
                        explanation=f"In '{col}', the category '{vc.index[0]}' accounts for {vc.iloc[0]*100:.1f}% of all non-null records.",
                        columns=[str(col)],
                        supporting_value=f"{vc.iloc[0]*100:.1f}% dominant class",
                        severity="info",
                        category="Distribution",
                        recommendation="Account for class imbalance if using this column as a grouping or target variable.",
                    )
                )

            if total_rows > 15 and non_null.nunique() / len(non_null) > 0.90:
                insights.append(
                    InsightItem(
                        id=uuid.uuid4().hex[:8],
                        title="High-Cardinality Identifier Column",
                        explanation=f"'{col}' has {non_null.nunique()} unique values out of {len(non_null)} rows ({non_null.nunique()/len(non_null)*100:.1f}% unique), suggesting an ID or free-text field.",
                        columns=[str(col)],
                        supporting_value=f"{non_null.nunique()} unique values",
                        severity="info",
                        category="Structure",
                        recommendation="Exclude identifier columns from correlation, clustering, or frequency-based charts.",
                    )
                )

    # 4. Numerical outliers & skewness
    num_cols = [c for c in df.columns if detect_column_type(df[c]) == "numerical"]
    for col in num_cols:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(s) < 5:
            continue
        q1, q3 = float(s.quantile(0.25)), float(s.quantile(0.75))
        iqr = q3 - q1
        if iqr > 0:
            outliers = int(((s < q1 - 1.5 * iqr) | (s > q3 + 1.5 * iqr)).sum())
            outlier_pct = outliers / len(s) * 100.0
            if outliers > 0 and outlier_pct >= 3.0:
                insights.append(
                    InsightItem(
                        id=uuid.uuid4().hex[:8],
                        title="Significant Outlier Concentration",
                        explanation=f"'{col}' contains {outliers} IQR-based outliers ({outlier_pct:.1f}% of values outside [{q1 - 1.5*iqr:.2f}, {q3 + 1.5*iqr:.2f}]).",
                        columns=[str(col)],
                        supporting_value=f"{outliers} outliers ({outlier_pct:.1f}%)",
                        severity="medium" if outlier_pct >= 8.0 else "low",
                        category="Outliers",
                        recommendation="Inspect outlier records in Data Cleaning; consider capping or removing extreme anomalies if they are data entry errors.",
                    )
                )

        skew_val = float(s.skew()) if len(s) > 2 else 0.0
        if abs(skew_val) >= 1.5:
            direction = "positively (right)" if skew_val > 0 else "negatively (left)"
            insights.append(
                InsightItem(
                    id=uuid.uuid4().hex[:8],
                    title="Strongly Skewed Distribution",
                    explanation=f"'{col}' exhibits strong {direction} skewness ({skew_val:.2f}), meaning extreme values pull the mean away from the median.",
                    columns=[str(col)],
                    supporting_value=f"Skewness = {skew_val:.2f}",
                    severity="info",
                    category="Distribution",
                    recommendation="Prefer median and IQR over mean and standard deviation when summarizing this column.",
                )
            )

    # 5. Strong correlations (explicitly noting correlation != causation)
    if len(num_cols) >= 2:
        corr_mat = df[num_cols].apply(pd.to_numeric, errors="coerce").corr(method="pearson")
        for i in range(len(num_cols)):
            for j in range(i + 1, len(num_cols)):
                c1, c2 = num_cols[i], num_cols[j]
                val = corr_mat.loc[c1, c2]
                if pd.notna(val) and abs(val) >= 0.70:
                    direction = "positive" if val > 0 else "negative"
                    is_redundant = abs(val) >= 0.95
                    insights.append(
                        InsightItem(
                            id=uuid.uuid4().hex[:8],
                            title="Potentially Redundant Columns" if is_redundant else f"Strong {direction.title()} Correlation",
                            explanation=(
                                f"'{c1}' and '{c2}' have a strong {direction} Pearson correlation of {val:.2f}. "
                                "Note: statistical correlation indicates linear association, not causation."
                            ),
                            columns=[str(c1), str(c2)],
                            supporting_value=f"r = {val:.2f}",
                            severity="medium" if is_redundant else "info",
                            category="Correlation",
                            recommendation=(
                                "Consider dropping one of the two nearly-collinear columns to avoid redundancy."
                                if is_redundant
                                else "Explore this relationship in the Visualization Studio scatter plot."
                            ),
                        )
                    )

    # Sort by severity priority
    sev_order = {"high": 0, "medium": 1, "low": 2, "info": 3}
    insights.sort(key=lambda x: sev_order.get(x.severity, 4))
    return insights
