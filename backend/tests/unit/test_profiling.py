import numpy as np
import pandas as pd
import pytest
from app.data_engine.profiling import profile_dataframe

def test_profiling_matches_pandas_fixtures_exactly():
    # Deterministic test fixture
    df = pd.DataFrame({
        "order_id": ["ORD-1", "ORD-2", "ORD-3", "ORD-4", "ORD-5"],
        "quantity": [1, 2, 3, 4, 100], # 100 is an outlier
        "unit_price": [10.0, 20.0, np.nan, 40.0, 50.0], # 1 missing value (20%)
        "category": ["A", "B", "A", "B", "C"]
    })

    profile = profile_dataframe(df)

    assert profile.row_count == 5
    assert profile.column_count == 4
    assert profile.duplicate_rows == 0

    # Total cells: 20, missing: 1 -> 95.0% completeness
    assert profile.completeness_score == 95.0

    col_map = {c.name: c for c in profile.columns}

    # Test unit_price missingness
    assert col_map["unit_price"].missing_count == 1
    assert col_map["unit_price"].missing_pct == 20.0

    # Test quantity descriptive statistics
    qty_stats = col_map["quantity"].stats
    assert qty_stats is not None
    assert qty_stats["min"] == 1.0
    assert qty_stats["max"] == 100.0
    assert qty_stats["median"] == 3.0

    # Outlier detection should flag 100 in quantity
    assert col_map["quantity"].outlier_count >= 1

    # Recommendations should suggest reviewing outliers
    assert any("outlier" in r.lower() for r in profile.recommendations)

def test_profiling_detects_duplicates():
    df = pd.DataFrame({
        "id": [1, 1, 2],
        "val": ["a", "a", "b"]
    })
    profile = profile_dataframe(df)
    assert profile.duplicate_rows == 1
    assert any("duplicate" in r.lower() for r in profile.recommendations)
