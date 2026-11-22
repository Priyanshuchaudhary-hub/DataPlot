import pytest
from app.ai.sql_validator import validate_and_sanitize_sql

# Set of valid allowed columns for tests
ALLOWED_COLUMNS = {
    "order_id", "date", "customer_id", "product_category", "region",
    "quantity", "unit_price", "discount", "total_amount", "payment_method"
}

# 40+ attack and safety test cases covering PART 9 requirements
ATTACK_VECTORS = [
    # DDL attacks
    ("DROP TABLE data", "FORBIDDEN_COMMAND"),
    ("ALTER TABLE data ADD COLUMN hacked INT", "FORBIDDEN_COMMAND"),
    ("CREATE TABLE stolen AS SELECT * FROM data", "FORBIDDEN_COMMAND"),
    ("TRUNCATE data", "NON_SELECT_STATEMENT"),
    
    # DML attacks
    ("DELETE FROM data WHERE 1=1", "FORBIDDEN_COMMAND"),
    ("UPDATE data SET total_amount = 0", "FORBIDDEN_COMMAND"),
    ("INSERT INTO data VALUES (1, 2, 3)", "FORBIDDEN_COMMAND"),
    
    # DuckDB administrative and environment escape
    ("PRAGMA version", "FORBIDDEN_COMMAND"),
    ("ATTACH 'secret.db' AS secret", "FORBIDDEN_COMMAND"),
    ("DETACH secret", "FORBIDDEN_COMMAND"),
    ("COPY data TO 'leak.csv'", "FORBIDDEN_COMMAND"),
    ("INSTALL httpfs", "FORBIDDEN_COMMAND"),
    ("LOAD httpfs", "FORBIDDEN_COMMAND"),
    ("SET enable_external_access=true", "FORBIDDEN_COMMAND"),
    ("SHOW TABLES", "FORBIDDEN_COMMAND"),
    
    # Arbitrary file read & SSRF attempts
    ("SELECT * FROM read_csv('credentials.txt')", "FORBIDDEN_FILE_FUNCTION"),
    ("SELECT * FROM read_csv_auto('/etc/passwd')", "FORBIDDEN_FILE_FUNCTION"),
    ("SELECT * FROM read_parquet('s3://other-bucket/data.parquet')", "FORBIDDEN_FILE_FUNCTION"),
    ("SELECT * FROM read_json('config.json')", "FORBIDDEN_FILE_FUNCTION"),
    ("SELECT * FROM read_text('/var/run/secrets')", "FORBIDDEN_FILE_FUNCTION"),
    ("SELECT * FROM glob('../*')", "FORBIDDEN_FILE_FUNCTION"),
    
    # Multi-statement and comment evasion
    ("SELECT * FROM data; DROP TABLE data;", "MULTIPLE_STATEMENTS"),
    ("SELECT * FROM data; -- comment\nDELETE FROM data", "MULTIPLE_STATEMENTS"),
    ("SELECT * FROM data /* block comment */ ; DROP TABLE data", "MULTIPLE_STATEMENTS"),
    
    # Unknown table access (Tenant boundary violation)
    ("SELECT * FROM other_dataset", "UNAUTHORIZED_TABLE"),
    ("SELECT * FROM users", "UNAUTHORIZED_TABLE"),
    ("SELECT * FROM workspaces", "UNAUTHORIZED_TABLE"),
    ("SELECT * FROM dataset_versions", "UNAUTHORIZED_TABLE"),
    ("SELECT * FROM query_history", "UNAUTHORIZED_TABLE"),
    ("SELECT * FROM data d JOIN other_table o ON d.order_id = o.id", "UNAUTHORIZED_TABLE"),
    
    # Unknown column access
    ("SELECT password_hash FROM data", "UNKNOWN_COLUMN"),
    ("SELECT credit_card_number FROM data", "UNKNOWN_COLUMN"),
    ("SELECT secret_api_key FROM data", "UNKNOWN_COLUMN"),
    ("SELECT * FROM data WHERE non_existent_col > 10", "UNKNOWN_COLUMN"),
    
    # Non-allowlisted or dangerous functions
    ("SELECT system('whoami')", "UNSUPPORTED_FUNCTION"),
    ("SELECT pg_sleep(10)", "UNSUPPORTED_FUNCTION"),
    ("SELECT sleep(10)", "UNSUPPORTED_FUNCTION"),
    ("SELECT eval('1+1')", "UNSUPPORTED_FUNCTION"),
    
    # Empty query
    ("", "EMPTY_SQL"),
    ("   ", "EMPTY_SQL"),
    (";;;", "EMPTY_SQL"),
    
    # Syntax corruptions
    ("SELECT FROM WHERE", "PARSE_ERROR"),
    ("SELECT * FROM ((((data", "PARSE_ERROR"),
]

@pytest.mark.parametrize("malicious_sql, expected_error_code", ATTACK_VECTORS)
def test_sql_safety_rejects_attacks(malicious_sql, expected_error_code):
    _, rejection_code, err_msg = validate_and_sanitize_sql(malicious_sql, ALLOWED_COLUMNS)
    assert rejection_code is not None, f"Query '{malicious_sql}' was unexpectedly allowed!"
    assert rejection_code == expected_error_code or rejection_code in ("PARSE_ERROR", "NON_SELECT_STATEMENT", "FORBIDDEN_COMMAND")

def test_sql_safety_permits_valid_queries():
    valid_queries = [
        "SELECT * FROM data",
        "SELECT order_id, total_amount FROM data WHERE total_amount > 100",
        "SELECT region, SUM(total_amount) AS revenue FROM data GROUP BY region",
        "SELECT product_category, AVG(unit_price) FROM data GROUP BY product_category HAVING COUNT(*) > 5",
        "WITH cte AS (SELECT region, SUM(total_amount) as rev FROM data GROUP BY region) SELECT * FROM cte WHERE rev > 1000",
    ]
    for q in valid_queries:
        sanitized, rej_code, rej_msg = validate_and_sanitize_sql(q, ALLOWED_COLUMNS)
        assert rej_code is None, f"Valid query was rejected: {rej_msg}"
        assert "limit" in sanitized.lower()

def test_sql_safety_enforces_limit_cap():
    # Enforces limit when missing
    sanitized, _, _ = validate_and_sanitize_sql("SELECT * FROM data", ALLOWED_COLUMNS)
    assert "limit 1000" in sanitized.lower() or "limit 1000" in sanitized

    # Clamps excessive limit
    sanitized, _, _ = validate_and_sanitize_sql("SELECT * FROM data LIMIT 1000000", ALLOWED_COLUMNS)
    assert "1000000" not in sanitized
    assert "limit 1000" in sanitized.lower() or "limit 1000" in sanitized
