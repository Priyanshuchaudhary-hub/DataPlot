"""Parquet helpers for pandas DataFrames.

DuckDB already ships with the backend for query execution, so its native
Parquet reader/writer is used instead of pulling in PyArrow.
"""
import os
import tempfile
from typing import Optional

import duckdb
import pandas as pd


def _escape_path(path: str) -> str:
    return path.replace("\\", "/").replace("'", "''")


def write_dataframe_to_parquet(df: pd.DataFrame, path: str) -> str:
    directory = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)

    con = duckdb.connect()
    try:
        con.register("source_df", df)
        con.execute(
            f"COPY (SELECT * FROM source_df) TO '{_escape_path(path)}' (FORMAT PARQUET)"
        )
    finally:
        con.close()
    return path


def dataframe_to_parquet_bytes(df: pd.DataFrame) -> bytes:
    fd, tmp_path = tempfile.mkstemp(suffix=".parquet")
    os.close(fd)
    try:
        write_dataframe_to_parquet(df, tmp_path)
        with open(tmp_path, "rb") as handle:
            return handle.read()
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def read_dataframe_from_parquet(path: str, columns: Optional[list] = None) -> pd.DataFrame:
    con = duckdb.connect()
    try:
        if columns:
            selected = ", ".join(f'"{col.replace(chr(34), chr(34) * 2)}"' for col in columns)
            query = f"SELECT {selected} FROM read_parquet(?)"
        else:
            query = "SELECT * FROM read_parquet(?)"
        return con.execute(query, [path]).df()
    finally:
        con.close()
