import math
from typing import Dict, Any, List
import numpy as np
import pandas as pd
from app.schemas.datasets import DatasetProfileResponse, ColumnProfile

def profile_dataframe(df: pd.DataFrame) -> DatasetProfileResponse:
    row_count = len(df)
    column_count = len(df.columns)
    duplicate_rows = int(df.duplicated().sum())

    total_cells = row_count * column_count
    missing_cells = int(df.isna().sum().sum())
    completeness_score = round(float((total_cells - missing_cells) / max(total_cells, 1)) * 100, 2)

    column_profiles: List[ColumnProfile] = []
    recommendations: List[str] = []

    if duplicate_rows > 0:
        recommendations.append(f"Remove {duplicate_rows} duplicate rows to ensure analytical integrity.")

    for col in df.columns:
        series = df[col]
        missing_count = int(series.isna().sum())
        missing_pct = round(float(missing_count / max(row_count, 1)) * 100, 2)
        unique_count = int(series.nunique(dropna=True))
        is_unique = unique_count == row_count and missing_count == 0

        # Sample values (up to 5 distinct non-null)
        sample_vals = series.dropna().unique()[:5].tolist()
        sample_values = [str(v) if not isinstance(v, (int, float, bool)) else v for v in sample_vals]

        stats_dict = None
        histogram_dict = None
        top_values = None
        outlier_count = 0

        # High missingness alert
        if missing_pct > 40:
            recommendations.append(f"Column '{col}' has {missing_pct}% missing values. Consider imputation or dropping.")

        # Numeric analysis
        if pd.api.types.is_numeric_dtype(series):
            valid = series.dropna()
            if not valid.empty:
                q1 = float(valid.quantile(0.25))
                median = float(valid.median())
                q3 = float(valid.quantile(0.75))
                iqr = q3 - q1
                lower_bound = q1 - 1.5 * iqr
                upper_bound = q3 + 1.5 * iqr

                outliers = valid[(valid < lower_bound) | (valid > upper_bound)]
                outlier_count = int(len(outliers))
                if outlier_count > 0:
                    recommendations.append(f"Column '{col}' has {outlier_count} statistical outlier(s). Review in Cleaning tab.")

                stats_dict = {
                    "mean": round(float(valid.mean()), 4),
                    "std": round(float(valid.std()), 4) if len(valid) > 1 else 0.0,
                    "min": round(float(valid.min()), 4),
                    "q25": round(q1, 4),
                    "median": round(median, 4),
                    "q75": round(q3, 4),
                    "max": round(float(valid.max()), 4),
                }

                # Histogram (10 bins)
                try:
                    counts, bin_edges = np.histogram(valid, bins=min(10, max(len(valid.unique()), 2)))
                    histogram_dict = {
                        "bins": [round(float(b), 2) for b in bin_edges.tolist()],
                        "counts": counts.tolist()
                    }
                except Exception:
                    pass

        # Categorical / String analysis
        elif pd.api.types.is_string_dtype(series) or pd.api.types.is_object_dtype(series):
            top_counts = series.value_counts(dropna=True).head(5).to_dict()
            top_values = {str(k): int(v) for k, v in top_counts.items()}

        column_profiles.append(
            ColumnProfile(
                name=col,
                dtype=str(series.dtype),
                missing_count=missing_count,
                missing_pct=missing_pct,
                unique_count=unique_count,
                is_unique=is_unique,
                sample_values=sample_values,
                stats=stats_dict,
                histogram=histogram_dict,
                top_values=top_values,
                outlier_count=outlier_count
            )
        )

    # Correlations for numeric columns
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    correlations = None
    if len(numeric_cols) >= 2:
        try:
            corr_matrix = df[numeric_cols].corr().fillna(0).to_dict()
            correlations = {
                c1: {c2: round(float(val), 4) for c2, val in row.items()}
                for c1, row in corr_matrix.items()
            }
        except Exception:
            pass

    return DatasetProfileResponse(
        row_count=row_count,
        column_count=column_count,
        completeness_score=completeness_score,
        duplicate_rows=duplicate_rows,
        columns=column_profiles,
        correlations=correlations,
        recommendations=recommendations[:10]
    )
