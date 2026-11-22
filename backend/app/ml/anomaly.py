from typing import List, Dict, Any, Optional
import numpy as np
import pandas as pd
from app.schemas.ml import AnomalyResult
from app.core.errors import ValidationError

def detect_anomalies(
    df: pd.DataFrame,
    method: str = "isolation_forest",
    columns: Optional[List[str]] = None,
    contamination: float = 0.05
) -> AnomalyResult:
    # Select numeric columns
    numeric_df = df.select_dtypes(include=[np.number]).dropna()
    if columns:
        valid_cols = [c for c in columns if c in numeric_df.columns]
        if not valid_cols:
            raise ValidationError("None of the specified columns are numeric or non-empty.")
        numeric_df = numeric_df[valid_cols]

    if numeric_df.empty or len(numeric_df.columns) == 0:
        raise ValidationError("Dataset has no numeric columns suitable for anomaly detection.")

    total_records = len(df)
    flagged_indices = []
    scores = []
    threshold_used: Dict[str, Any] = {}
    summary = ""

    if method == "zscore":
        # Robust Z-Score via Median and MAD (Median Absolute Deviation)
        scores_matrix = []
        for col in numeric_df.columns:
            s = numeric_df[col]
            med = s.median()
            mad = np.median(np.abs(s - med)) or 1e-6
            z_scores = 0.6745 * np.abs(s - med) / mad
            scores_matrix.append(z_scores)

        max_z = np.max(scores_matrix, axis=0)
        threshold = 3.5 # Standard robust Z-score cutoff
        flagged_mask = max_z > threshold
        flagged_indices = numeric_df.index[flagged_mask].tolist()
        scores = max_z[flagged_mask].tolist()
        threshold_used = {"method": "Robust Z-Score (MAD)", "threshold": threshold}
        summary = f"Identified {len(flagged_indices)} records exceeding 3.5x MAD from median."

    elif method == "iqr":
        # Interquartile range outlier detection
        outlier_mask = pd.Series(False, index=numeric_df.index)
        for col in numeric_df.columns:
            s = numeric_df[col]
            q1 = s.quantile(0.25)
            q3 = s.quantile(0.75)
            iqr = q3 - q1
            col_outliers = (s < (q1 - 1.5 * iqr)) | (s > (q3 + 1.5 * iqr))
            outlier_mask = outlier_mask | col_outliers

        flagged_indices = numeric_df.index[outlier_mask].tolist()
        scores = [1.0] * len(flagged_indices)
        threshold_used = {"method": "IQR (Tukey's Fences)", "multiplier": 1.5}
        summary = f"Identified {len(flagged_indices)} records beyond 1.5x IQR from quartiles."

    else:
        # Multivariate Isolation Forest
        from sklearn.ensemble import IsolationForest
        from sklearn.preprocessing import StandardScaler

        scaler = StandardScaler()
        scaled_data = scaler.fit_transform(numeric_df)

        iso = IsolationForest(
            contamination=contamination,
            random_state=42, # Fixed seed for deterministic repeatability
            n_estimators=100
        )
        preds = iso.fit_predict(scaled_data) # -1 is anomaly, 1 is normal
        decision_scores = -iso.score_samples(scaled_data)

        flagged_mask = preds == -1
        flagged_indices = numeric_df.index[flagged_mask].tolist()
        scores = decision_scores[flagged_mask].tolist()
        threshold_used = {
            "method": "Isolation Forest",
            "contamination": contamination,
            "estimators": 100,
            "seed": 42
        }
        summary = f"Multivariate Isolation Forest identified {len(flagged_indices)} high-dimensional anomalies."

    flagged_records = []
    for idx, score in zip(flagged_indices, scores):
        row_dict = df.loc[idx].fillna("").to_dict()
        row_dict["_anomaly_score"] = round(float(score), 3)
        flagged_records.append(row_dict)

    # Sort flagged records by anomaly score descending
    flagged_records.sort(key=lambda r: r.get("_anomaly_score", 0), reverse=True)

    anomaly_count = len(flagged_records)
    anomaly_pct = round(float(anomaly_count / max(total_records, 1)) * 100, 2)

    return AnomalyResult(
        method=method,
        total_records=total_records,
        anomaly_count=anomaly_count,
        anomaly_percentage=anomaly_pct,
        threshold_used=threshold_used,
        flagged_records=flagged_records[:100], # Max 100 in response
        summary=summary,
        disclaimer="An anomaly score is an indicator, not proof of fraud or error."
    )
