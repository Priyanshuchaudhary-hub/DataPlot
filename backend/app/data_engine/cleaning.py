import re
from typing import List, Dict, Any, Tuple
import pandas as pd
import numpy as np
from app.schemas.datasets import CleaningOperation, CleanPreviewResponse
from app.core.errors import ValidationError

def apply_cleaning_operations(
    df: pd.DataFrame,
    operations: List[CleaningOperation]
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    cleaned_df = df.copy()
    summary: Dict[str, Any] = {}

    for op in operations:
        action = op.action
        col = op.column
        params = op.params or {}

        if action == "trim_whitespace":
            if col and col in cleaned_df.columns:
                if pd.api.types.is_string_dtype(cleaned_df[col]) or pd.api.types.is_object_dtype(cleaned_df[col]):
                    cleaned_df[col] = cleaned_df[col].astype(str).str.strip()
                    summary[f"trim_{col}"] = "Trimmed leading/trailing whitespace"
            else:
                str_cols = cleaned_df.select_dtypes(include=["object", "string"]).columns
                for c in str_cols:
                    cleaned_df[c] = cleaned_df[c].astype(str).str.strip()
                summary["trim_all"] = f"Trimmed whitespace across {len(str_cols)} text columns"

        elif action == "remove_duplicates":
            before = len(cleaned_df)
            cleaned_df = cleaned_df.drop_duplicates()
            dropped = before - len(cleaned_df)
            summary["remove_duplicates"] = f"Removed {dropped} duplicate rows"

        elif action == "fill_nulls":
            if not col or col not in cleaned_df.columns:
                raise ValidationError(f"Column '{col}' required for fill_nulls")
            strategy = params.get("strategy", "constant")
            val = params.get("value", 0)

            if strategy == "mean" and pd.api.types.is_numeric_dtype(cleaned_df[col]):
                fill_val = cleaned_df[col].mean()
                cleaned_df[col] = cleaned_df[col].fillna(fill_val)
                summary[f"fill_{col}"] = f"Filled nulls with mean ({round(fill_val, 2)})"
            elif strategy == "median" and pd.api.types.is_numeric_dtype(cleaned_df[col]):
                fill_val = cleaned_df[col].median()
                cleaned_df[col] = cleaned_df[col].fillna(fill_val)
                summary[f"fill_{col}"] = f"Filled nulls with median ({round(fill_val, 2)})"
            elif strategy == "mode":
                mode_val = cleaned_df[col].mode().dropna()
                if not mode_val.empty:
                    cleaned_df[col] = cleaned_df[col].fillna(mode_val.iloc[0])
                    summary[f"fill_{col}"] = f"Filled nulls with mode ({mode_val.iloc[0]})"
            elif strategy == "ffill":
                cleaned_df[col] = cleaned_df[col].ffill()
                summary[f"fill_{col}"] = "Filled nulls with forward fill"
            else:
                cleaned_df[col] = cleaned_df[col].fillna(val)
                summary[f"fill_{col}"] = f"Filled nulls with constant '{val}'"

        elif action == "drop_nulls":
            target_cols = params.get("columns", [col] if col else None)
            before = len(cleaned_df)
            if target_cols:
                valid_cols = [c for c in target_cols if c in cleaned_df.columns]
                cleaned_df = cleaned_df.dropna(subset=valid_cols)
            else:
                cleaned_df = cleaned_df.dropna()
            summary["drop_nulls"] = f"Dropped {before - len(cleaned_df)} rows containing nulls"

        elif action == "rename_column":
            new_name = params.get("new_name")
            if not col or not new_name or col not in cleaned_df.columns:
                raise ValidationError("Valid old and new column names required for rename")
            safe_new = re.sub(r"[^a-zA-Z0-9_]+", "_", str(new_name)).strip("_").lower()
            cleaned_df = cleaned_df.rename(columns={col: safe_new})
            summary[f"rename_{col}"] = f"Renamed to '{safe_new}'"

        elif action == "parse_dates":
            if not col or col not in cleaned_df.columns:
                raise ValidationError(f"Column '{col}' required for parse_dates")
            fmt = params.get("format")
            cleaned_df[col] = pd.to_datetime(cleaned_df[col], format=fmt, errors="coerce")
            summary[f"parse_{col}"] = "Parsed to datetime"

        elif action == "cap_outliers":
            # Cap outliers using IQR bounds (only when explicitly selected)
            if not col or col not in cleaned_df.columns or not pd.api.types.is_numeric_dtype(cleaned_df[col]):
                continue
            q1 = cleaned_df[col].quantile(0.25)
            q3 = cleaned_df[col].quantile(0.75)
            iqr = q3 - q1
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            cleaned_df[col] = cleaned_df[col].clip(lower=lower, upper=upper)
            summary[f"cap_{col}"] = f"Capped outliers to IQR bounds [{round(lower, 2)}, {round(upper, 2)}]"

    return cleaned_df, summary

def preview_cleaning(df: pd.DataFrame, operations: List[CleaningOperation]) -> CleanPreviewResponse:
    cleaned_df, summary = apply_cleaning_operations(df, operations)
    sample_before = df.head(5).fillna("").to_dict(orient="records")
    sample_after = cleaned_df.head(5).fillna("").to_dict(orient="records")

    return CleanPreviewResponse(
        rows_before=len(df),
        rows_after=len(cleaned_df),
        changes_summary=summary,
        sample_before=sample_before,
        sample_after=sample_after
    )
