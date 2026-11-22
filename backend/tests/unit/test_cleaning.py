import pandas as pd
import numpy as np
import pytest
from app.data_engine.cleaning import apply_cleaning_operations
from app.schemas.datasets import CleaningOperation

def test_cleaning_trim_whitespace():
    df = pd.DataFrame({"name": ["  Alice  ", "Bob  ", "  Charlie"]})
    op = CleaningOperation(action="trim_whitespace", column="name")
    cleaned, summary = apply_cleaning_operations(df, [op])
    assert cleaned["name"].tolist() == ["Alice", "Bob", "Charlie"]

def test_cleaning_remove_duplicates():
    df = pd.DataFrame({"val": [1, 1, 2, 3, 3]})
    op = CleaningOperation(action="remove_duplicates")
    cleaned, summary = apply_cleaning_operations(df, [op])
    assert len(cleaned) == 3
    assert cleaned["val"].tolist() == [1, 2, 3]

def test_cleaning_fill_nulls_median():
    df = pd.DataFrame({"num": [10.0, 20.0, np.nan, 40.0]})
    op = CleaningOperation(action="fill_nulls", column="num", params={"strategy": "median"})
    cleaned, summary = apply_cleaning_operations(df, [op])
    # Median of [10, 20, 40] is 20.0
    assert cleaned["num"].iloc[2] == 20.0
    assert cleaned["num"].isna().sum() == 0

def test_cleaning_drop_nulls():
    df = pd.DataFrame({"a": [1, np.nan, 3], "b": [4, 5, 6]})
    op = CleaningOperation(action="drop_nulls", params={"columns": ["a"]})
    cleaned, summary = apply_cleaning_operations(df, [op])
    assert len(cleaned) == 2
    assert cleaned["a"].tolist() == [1.0, 3.0]

def test_cleaning_cap_outliers():
    df = pd.DataFrame({"val": [10, 11, 12, 13, 14, 1000]})
    op = CleaningOperation(action="cap_outliers", column="val")
    cleaned, summary = apply_cleaning_operations(df, [op])
    assert cleaned["val"].max() < 1000
