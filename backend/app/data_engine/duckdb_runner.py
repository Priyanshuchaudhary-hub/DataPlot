import time
import duckdb
from typing import Dict, Any, List, Tuple
import pandas as pd
from app.core.config import settings
from app.core.errors import AppError

class DuckDBRunner:
    @staticmethod
    def execute_query(
        parquet_path: str,
        sql: str,
        timeout_seconds: int = 10,
        max_rows: int = 1000
    ) -> Tuple[List[str], List[Dict[str, Any]], int, bool, int]:
        """
        Executes a validated read-only SQL query over a registered view 'data'
        in a hardened ephemeral DuckDB in-memory database.
        Returns: (columns, rows, total_count, truncated, execution_ms)
        """
        start_time = time.time()
        
        # Fresh ephemeral in-memory connection per query
        con = duckdb.connect(database=":memory:", read_only=False)
        try:
            # 1. Materialize Parquet into in-memory table 'data'
            normalized_path = parquet_path.replace("\\", "/")
            con.execute(f"CREATE TABLE data AS SELECT * FROM read_parquet('{normalized_path}')")

            # 2. Hardening settings (PART 3.2)
            con.execute("SET enable_external_access=false")
            con.execute("SET memory_limit='512MB'")
            con.execute("SET threads=2")
            con.execute("SET lock_configuration=true")

            # 3. Execute query with LIMIT enforcement
            cur = con.cursor()
            result_df = cur.execute(sql).fetch_df()
            execution_ms = int((time.time() - start_time) * 1000)

            columns = list(result_df.columns)
            total_count = len(result_df)
            truncated = total_count > max_rows

            if truncated:
                result_df = result_df.head(max_rows)

            # Convert to JSON serializable dictionaries (handle NaN / Timestamps)
            result_df = result_df.where(pd.notnull(result_df), None)
            rows = result_df.to_dict(orient="records")

            return columns, rows, total_count, truncated, execution_ms

        except duckdb.Error as e:
            raise AppError(code="QUERY_EXECUTION_ERROR", message=f"DuckDB execution error: {str(e)}", status_code=400)
        finally:
            con.close()
