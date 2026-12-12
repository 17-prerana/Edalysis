from __future__ import annotations

from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd
from scipy import stats as scipy_stats

from app.services.profiler import detect_column_type
from app.utils.json_utils import df_to_records, to_python_scalar


def compute_descriptive_statistics(df: pd.DataFrame) -> Dict[str, Any]:
    numerical_stats: List[Dict[str, Any]] = []
    categorical_stats: List[Dict[str, Any]] = []

    for col in df.columns:
        col_type = detect_column_type(df[col])
        if col_type == "numerical":
            s = pd.to_numeric(df[col], errors="coerce").dropna()
            if len(s) == 0:
                continue
            q25 = float(s.quantile(0.25))
            q50 = float(s.quantile(0.50))
            q75 = float(s.quantile(0.75))
            skew_val = float(s.skew()) if len(s) > 2 else 0.0
            kurt_val = float(s.kurt()) if len(s) > 3 else 0.0
            mode_s = s.mode()
            mode_val = to_python_scalar(mode_s.iloc[0]) if len(mode_s) > 0 else None

            if abs(skew_val) < 0.5:
                dist_shape = "Approximately symmetric"
            elif skew_val >= 0.5:
                dist_shape = "Right-skewed (positively skewed)"
            else:
                dist_shape = "Left-skewed (negatively skewed)"

            numerical_stats.append(
                {
                    "column": str(col),
                    "count": int(len(s)),
                    "missing": int(df[col].isna().sum()),
                    "mean": to_python_scalar(s.mean()),
                    "median": to_python_scalar(q50),
                    "mode": mode_val,
                    "std": to_python_scalar(s.std()) if len(s) > 1 else 0.0,
                    "variance": to_python_scalar(s.var()) if len(s) > 1 else 0.0,
                    "min": to_python_scalar(s.min()),
                    "q25": to_python_scalar(q25),
                    "q75": to_python_scalar(q75),
                    "iqr": to_python_scalar(q75 - q25),
                    "max": to_python_scalar(s.max()),
                    "skewness": to_python_scalar(skew_val),
                    "kurtosis": to_python_scalar(kurt_val),
                    "distribution_shape": dist_shape,
                }
            )
        else:
            s = df[col].dropna().astype(str)
            if len(s) == 0:
                continue
            vc = s.value_counts()
            categorical_stats.append(
                {
                    "column": str(col),
                    "detected_type": col_type,
                    "count": int(len(s)),
                    "missing": int(df[col].isna().sum()),
                    "unique": int(s.nunique()),
                    "top": str(vc.index[0]),
                    "top_freq": int(vc.iloc[0]),
                    "top_pct": round((int(vc.iloc[0]) / len(s)) * 100.0, 2),
                }
            )

    return {
        "numerical": numerical_stats,
        "categorical": categorical_stats,
    }


def compute_distributions(df: pd.DataFrame, column: Optional[str] = None, bins: int = 15) -> Dict[str, Any]:
    target_cols = [column] if column and column in df.columns else list(df.columns)
    numerical_distributions: List[Dict[str, Any]] = []
    categorical_distributions: List[Dict[str, Any]] = []

    for col in target_cols:
        col_type = detect_column_type(df[col])
        if col_type == "numerical":
            s = pd.to_numeric(df[col], errors="coerce").dropna()
            if len(s) == 0:
                continue
            arr = s.to_numpy(dtype=float)
            counts, edges = np.histogram(arr, bins=min(bins, max(5, int(np.sqrt(len(arr))))))
            histogram = [
                {
                    "bin_start": to_python_scalar(edges[i]),
                    "bin_end": to_python_scalar(edges[i + 1]),
                    "label": f"{edges[i]:.2f} - {edges[i + 1]:.2f}",
                    "count": int(counts[i]),
                }
                for i in range(len(counts))
            ]

            # KDE density points if variance > 0 and >= 3 samples
            density: List[Dict[str, Any]] = []
            if len(arr) >= 3 and np.std(arr) > 0:
                try:
                    kde = scipy_stats.gaussian_kde(arr)
                    xs = np.linspace(float(arr.min()), float(arr.max()), 40)
                    ys = kde(xs)
                    density = [
                        {"x": to_python_scalar(x), "density": to_python_scalar(y)}
                        for x, y in zip(xs, ys)
                    ]
                except Exception:
                    density = []

            q1, med, q3 = np.percentile(arr, [25, 50, 75])
            iqr = q3 - q1
            whisker_low = float(max(arr.min(), q1 - 1.5 * iqr))
            whisker_high = float(min(arr.max(), q3 + 1.5 * iqr))

            numerical_distributions.append(
                {
                    "column": str(col),
                    "histogram": histogram,
                    "density": density,
                    "boxplot": {
                        "min": to_python_scalar(arr.min()),
                        "whisker_low": to_python_scalar(whisker_low),
                        "q25": to_python_scalar(q1),
                        "median": to_python_scalar(med),
                        "q75": to_python_scalar(q3),
                        "whisker_high": to_python_scalar(whisker_high),
                        "max": to_python_scalar(arr.max()),
                    },
                    "skewness": to_python_scalar(s.skew()) if len(s) > 2 else 0.0,
                    "kurtosis": to_python_scalar(s.kurt()) if len(s) > 3 else 0.0,
                }
            )
        else:
            s = df[col].dropna().astype(str)
            if len(s) == 0:
                continue
            vc = s.value_counts()
            total = len(s)
            categories = [
                {
                    "category": str(k),
                    "count": int(v),
                    "percentage": round((int(v) / total) * 100.0, 2),
                }
                for k, v in vc.head(20).items()
            ]
            categorical_distributions.append(
                {
                    "column": str(col),
                    "detected_type": col_type,
                    "total_non_null": int(total),
                    "unique_count": int(s.nunique()),
                    "categories": categories,
                }
            )

    return {
        "numerical": numerical_distributions,
        "categorical": categorical_distributions,
    }


def compute_correlations(df: pd.DataFrame, columns: Optional[List[str]] = None) -> Dict[str, Any]:
    num_cols = [
        c for c in df.columns
        if detect_column_type(df[c]) == "numerical" and (not columns or c in columns)
    ]
    if len(num_cols) < 2:
        return {
            "columns": num_cols,
            "pearson": [],
            "spearman": [],
            "top_pairs": [],
            "message": "At least 2 numerical columns are required for correlation analysis.",
        }

    num_df = df[num_cols].apply(pd.to_numeric, errors="coerce")
    pearson_df = num_df.corr(method="pearson")
    spearman_df = num_df.corr(method="spearman")

    def _matrix_to_list(mat: pd.DataFrame) -> List[Dict[str, Any]]:
        rows = []
        for r in mat.index:
            row_dict: Dict[str, Any] = {"column": str(r)}
            for c in mat.columns:
                row_dict[str(c)] = to_python_scalar(mat.loc[r, c])
            rows.append(row_dict)
        return rows

    pairs: List[Dict[str, Any]] = []
    for i in range(len(num_cols)):
        for j in range(i + 1, len(num_cols)):
            c1, c2 = num_cols[i], num_cols[j]
            p_val = to_python_scalar(pearson_df.loc[c1, c2])
            s_val = to_python_scalar(spearman_df.loc[c1, c2])
            if p_val is not None:
                pairs.append(
                    {
                        "col_a": str(c1),
                        "col_b": str(c2),
                        "pearson": p_val,
                        "spearman": s_val,
                        "abs_pearson": round(abs(p_val), 4),
                    }
                )
    pairs.sort(key=lambda x: x["abs_pearson"], reverse=True)

    return {
        "columns": [str(c) for c in num_cols],
        "pearson": _matrix_to_list(pearson_df),
        "spearman": _matrix_to_list(spearman_df),
        "top_pairs": pairs[:15],
    }


def compute_outliers(df: pd.DataFrame) -> Dict[str, Any]:
    num_cols = [c for c in df.columns if detect_column_type(df[c]) == "numerical"]
    results: List[Dict[str, Any]] = []
    total_rows = len(df)

    for col in num_cols:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(s) < 4:
            continue
        q1 = float(s.quantile(0.25))
        q3 = float(s.quantile(0.75))
        iqr = q3 - q1
        lower = q1 - 1.5 * iqr
        upper = q3 + 1.5 * iqr
        iqr_mask = (s < lower) | (s > upper) if iqr > 0 else pd.Series(False, index=s.index)
        iqr_count = int(iqr_mask.sum())

        std = float(s.std())
        if std > 0:
            z_scores = ((s - float(s.mean())) / std).abs()
            z_count = int((z_scores > 3.0).sum())
        else:
            z_count = 0

        sample_outliers = [to_python_scalar(v) for v in s[iqr_mask].head(10).tolist()]

        results.append(
            {
                "column": str(col),
                "total_non_null": int(len(s)),
                "iqr_outlier_count": iqr_count,
                "iqr_outlier_pct": round((iqr_count / max(total_rows, 1)) * 100.0, 2),
                "zscore_outlier_count": z_count,
                "zscore_outlier_pct": round((z_count / max(total_rows, 1)) * 100.0, 2),
                "iqr_lower_bound": to_python_scalar(lower),
                "iqr_upper_bound": to_python_scalar(upper),
                "sample_outliers": sample_outliers,
            }
        )

    return {"columns": results}


def compute_bivariate(df: pd.DataFrame, col_x: str, col_y: str) -> Dict[str, Any]:
    if col_x not in df.columns or col_y not in df.columns:
        return {"error": "Selected columns not found."}

    tx = detect_column_type(df[col_x])
    ty = detect_column_type(df[col_y])

    if tx == "numerical" and ty == "numerical":
        sub = df[[col_x, col_y]].apply(pd.to_numeric, errors="coerce").dropna()
        if len(sub) == 0:
            return {"mode": "num_num", "points": [], "pearson": None, "spearman": None}
        pearson = to_python_scalar(sub[col_x].corr(sub[col_y], method="pearson"))
        spearman = to_python_scalar(sub[col_x].corr(sub[col_y], method="spearman"))
        sample = sub.head(500)
        points = [
            {"x": to_python_scalar(r[col_x]), "y": to_python_scalar(r[col_y])}
            for _, r in sample.iterrows()
        ]
        return {
            "mode": "num_num",
            "col_x": col_x,
            "col_y": col_y,
            "pearson": pearson,
            "spearman": spearman,
            "count": int(len(sub)),
            "points": points,
        }

    if (tx == "numerical" and ty != "numerical") or (ty == "numerical" and tx != "numerical"):
        num_col = col_x if tx == "numerical" else col_y
        cat_col = col_y if tx == "numerical" else col_x
        sub = df[[cat_col, num_col]].copy()
        sub[num_col] = pd.to_numeric(sub[num_col], errors="coerce")
        sub = sub.dropna()
        grouped = sub.groupby(cat_col)[num_col].agg(["count", "mean", "median", "min", "max"]).reset_index()
        grouped = grouped.sort_values("mean", ascending=False).head(20)
        groups = [
            {
                "category": str(r[cat_col]),
                "count": int(r["count"]),
                "mean": to_python_scalar(r["mean"]),
                "median": to_python_scalar(r["median"]),
                "min": to_python_scalar(r["min"]),
                "max": to_python_scalar(r["max"]),
            }
            for _, r in grouped.iterrows()
        ]
        return {
            "mode": "num_cat",
            "num_col": num_col,
            "cat_col": cat_col,
            "groups": groups,
        }

    # Categorical vs Categorical
    sub = df[[col_x, col_y]].dropna().astype(str)
    top_x = sub[col_x].value_counts().head(10).index
    top_y = sub[col_y].value_counts().head(10).index
    filtered = sub[sub[col_x].isin(top_x) & sub[col_y].isin(top_y)]
    ct = pd.crosstab(filtered[col_x], filtered[col_y])
    contingency = []
    for idx in ct.index:
        row_obj: Dict[str, Any] = {"category": str(idx)}
        for c in ct.columns:
            row_obj[str(c)] = int(ct.loc[idx, c])
        contingency.append(row_obj)
    return {
        "mode": "cat_cat",
        "col_x": col_x,
        "col_y": col_y,
        "y_categories": [str(c) for c in ct.columns],
        "contingency": contingency,
    }
