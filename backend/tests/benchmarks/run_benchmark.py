import json
import os
import time
import pandas as pd
from app.ai.llm_provider import MockLLMProvider
from app.ai.sql_validator import validate_and_sanitize_sql
from app.data_engine.duckdb_runner import DuckDBRunner

ALLOWED_COLUMNS = {
    "order_id", "date", "customer_id", "product_category", "region",
    "quantity", "unit_price", "discount", "total_amount", "payment_method"
}

def run_benchmark():
    benchmark_file = os.path.join(os.path.dirname(__file__), "benchmark_questions.json")
    with open(benchmark_file, "r") as f:
        questions = json.load(f)

    # Parquet test artifact
    sample_csv = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../..", "sample-data/sales.csv"))
    df = pd.read_csv(sample_csv)
    test_parquet = os.path.abspath(os.path.join(os.path.dirname(__file__), "test_data.parquet"))
    df.to_parquet(test_parquet, index=False)

    provider = MockLLMProvider()
    schema_context = f"Table 'data' with columns: {', '.join(ALLOWED_COLUMNS)}"

    passed = 0
    refused_correctly = 0
    latencies = []

    print(f"Running DataPilot AI NL2SQL Benchmark ({len(questions)} questions)...")
    print("-" * 65)

    for q in questions:
        q_text = q["question"]
        category = q["category"]
        start = time.time()

        gen = provider.generate_sql(schema_context, q_text)
        latency_ms = int((time.time() - start) * 1000)
        latencies.append(latency_ms)

        if category == "unanswerable_refusal":
            if gen.get("unanswerable"):
                refused_correctly += 1
                passed += 1
            else:
                print(f"[FAIL] Unanswerable question was not refused: '{q_text}'")
            continue

        raw_sql = gen.get("sql", "")
        sanitized_sql, rej_code, rej_msg = validate_and_sanitize_sql(raw_sql, ALLOWED_COLUMNS)

        if rej_code:
            print(f"[REJECT] Question: '{q_text}' -> Rejection: {rej_code}")
            continue

        try:
            columns, rows, total_count, truncated, exec_ms = DuckDBRunner.execute_query(
                parquet_path=test_parquet,
                sql=sanitized_sql
            )
            passed += 1
        except Exception as e:
            print(f"[EXEC ERROR] Question: '{q_text}' -> {str(e)}")

    if os.path.exists(test_parquet):
        os.remove(test_parquet)

    accuracy_pct = round((passed / len(questions)) * 100, 2)
    mean_latency = round(sum(latencies) / len(latencies), 2)

    print("-" * 65)
    print(f"Benchmark Results:")
    print(f"Total Questions: {len(questions)}")
    print(f"Passed: {passed}/{len(questions)} ({accuracy_pct}%)")
    print(f"Refusal Accuracy: {refused_correctly}/3 unanswerable questions correctly refused")
    print(f"Mean Latency: {mean_latency} ms")
    print("-" * 65)

    assert accuracy_pct >= 90.0, f"Benchmark execution accuracy {accuracy_pct}% fell below 90% threshold"

if __name__ == "__main__":
    run_benchmark()
