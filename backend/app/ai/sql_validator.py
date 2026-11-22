from typing import Tuple, Optional, Set, List, Dict, Any
import sqlglot
from sqlglot import exp

# Allowlisted functions for DuckDB analytical queries
ALLOWED_FUNCTIONS = {
    # Aggregates
    "count", "sum", "avg", "min", "max", "stddev", "stddev_samp", "variance",
    "median", "mode", "approx_count_distinct", "quantile_cont", "quantile_disc",
    # Math
    "abs", "round", "floor", "ceil", "power", "sqrt", "log", "exp", "coalesce", "nullif",
    # Date / Time
    "date_trunc", "date_part", "extract", "strftime", "strptime", "epoch", "now",
    "current_date", "current_timestamp", "age",
    # String
    "lower", "upper", "trim", "ltrim", "rtrim", "substring", "substr", "length",
    "concat", "replace", "like", "ilike", "regexp_matches",
    # Window
    "row_number", "rank", "dense_rank", "ntile", "lag", "lead", "first_value", "last_value",
    # Cast
    "cast", "try_cast"
}

FORBIDDEN_KEYWORDS = {
    "drop", "delete", "insert", "update", "create", "alter", "copy", "attach", "detach",
    "pragma", "install", "load", "set", "use", "show", "describe", "explain"
}

FORBIDDEN_FUNCTIONS = {
    "read_csv", "read_csv_auto", "read_parquet", "read_json", "read_text", "glob",
    "scan_parquet", "parquet_scan", "csv_scan"
}

def validate_and_sanitize_sql(
    sql: str,
    allowed_columns: Set[str],
    max_limit: int = 1000
) -> Tuple[str, Optional[str], Optional[str]]:
    """
    Validates a SQL string using SQLGlot DuckDB dialect.
    Returns: (sanitized_sql, rejection_code, user_message)
    If valid, rejection_code and user_message are None.
    """
    cleaned_sql = sql.strip().rstrip(";")
    if not cleaned_sql:
        return "", "EMPTY_SQL", "SQL query cannot be empty"

    # Quick heuristic check for forbidden commands
    lower_sql = cleaned_sql.lower()
    for kw in FORBIDDEN_KEYWORDS:
        if re_match := f"\\b{kw}\\b":
            import re
            if re.search(re_match, lower_sql) and not lower_sql.startswith("select") and not lower_sql.startswith("with"):
                return "", "FORBIDDEN_COMMAND", f"Keyword '{kw.upper()}' is not permitted in read-only queries"

    try:
        parsed = sqlglot.parse(cleaned_sql, read="duckdb")
    except Exception as e:
        return "", "PARSE_ERROR", f"Syntax error in SQL query: {str(e)}"

    if len(parsed) != 1:
        return "", "MULTIPLE_STATEMENTS", "Only a single SQL statement is allowed"

    ast = parsed[0]
    if ast is None:
        return "", "EMPTY_STATEMENT", "No valid SQL statement found"

    # Statement type check: must be Select or With ending in Select
    if not isinstance(ast, (exp.Select, exp.Union)):
        return "", "NON_SELECT_STATEMENT", "Only SELECT queries are allowed"

    # Check for forbidden functions and tables in the entire tree
    for node in ast.walk():
        # Check specific SQLGlot DuckDB file reading expressions
        if isinstance(node, (exp.ReadCSV, exp.ReadParquet)) or node.__class__.__name__ in ("ReadCSV", "ReadParquet", "ScanParquet"):
            return "", "FORBIDDEN_FILE_FUNCTION", "File access function is strictly forbidden"

        # Check forbidden functions
        if isinstance(node, (exp.Anonymous, exp.Func)):
            func_name = node.name.lower()
            if func_name in FORBIDDEN_FUNCTIONS or any(func_name.startswith(fn) for fn in FORBIDDEN_FUNCTIONS):
                return "", "FORBIDDEN_FILE_FUNCTION", f"File access function '{func_name}' is strictly forbidden"
            if func_name not in ALLOWED_FUNCTIONS and not isinstance(node, (exp.Count, exp.Sum, exp.Avg, exp.Min, exp.Max, exp.Cast, exp.Coalesce)):
                # If it's a built-in expression that sqlglot wraps, allow standard ones
                if not hasattr(exp, func_name.capitalize()):
                    return "", "UNSUPPORTED_FUNCTION", f"Function '{func_name}' is not in the approved analytics allowlist"

        # Check table references
        if isinstance(node, exp.Table):
            for f in node.find_all((exp.Anonymous, exp.Func, exp.ReadCSV, exp.ReadParquet)):
                return "", "FORBIDDEN_FILE_FUNCTION", "File access function is strictly forbidden"
            table_name = node.name.lower()
            if table_name in FORBIDDEN_FUNCTIONS or any(table_name.startswith(fn) for fn in FORBIDDEN_FUNCTIONS):
                return "", "FORBIDDEN_FILE_FUNCTION", f"File access function '{table_name}' is strictly forbidden"
            # Allow CTE references or the primary view 'data'
            ctes = [cte.alias_or_name.lower() for cte in ast.find_all(exp.CTE)]
            if table_name != "data" and table_name not in ctes:
                return "", "UNAUTHORIZED_TABLE", f"Queries are only permitted against the 'data' view (found '{table_name}')"

        # Check column references
        if isinstance(node, exp.Column):
            col_name = node.name.lower()
            # Skip checking CTE alias references or '*'
            if col_name != "*" and col_name not in allowed_columns:
                # Check if it's an alias created in a CTE or subquery
                aliases = {a.alias_or_name.lower() for a in ast.find_all(exp.Alias)}
                if col_name not in aliases:
                    return "", "UNKNOWN_COLUMN", f"Column '{col_name}' does not exist in this dataset"

    # Enforce or inject LIMIT <= 1000
    limit_node = ast.find(exp.Limit)
    if limit_node:
        try:
            val = int(limit_node.expression.this)
            if val > max_limit or val <= 0:
                limit_node.set("expression", exp.Literal.number(max_limit))
        except Exception:
            limit_node.set("expression", exp.Literal.number(max_limit))
    else:
        ast = ast.limit(max_limit)

    sanitized_sql = ast.sql(dialect="duckdb")
    return sanitized_sql, None, None
