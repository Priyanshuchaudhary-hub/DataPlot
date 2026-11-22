import pytest
import pandas as pd
import numpy as np
from app.ml.forecasting import run_forecast_pipeline
from app.ml.anomaly import detect_anomalies
from app.core.errors import ValidationError

def test_forecast_no_future_leakage():
    # Construct 30 days of data
    dates = pd.date_range("2024-01-01", periods=30, freq="D")
    df = pd.DataFrame({
        "order_date": dates,
        "revenue": np.arange(30) * 10 + 100
    })

    result = run_forecast_pipeline(
        df=df,
        date_column="order_date",
        target_column="revenue",
        horizon=7
    )

    assert result.forecast_points is not None
    assert len(result.forecast_points) == 7
    # Future dates must strictly follow historical dates
    last_hist = result.history_points[-1]["date"]
    first_forecast = result.forecast_points[0].date
    assert first_forecast > last_hist

def test_forecast_insufficient_history_raises_error():
    # Only 5 days (minimum is 12)
    dates = pd.date_range("2024-01-01", periods=5, freq="D")
    df = pd.DataFrame({"order_date": dates, "revenue": [10, 20, 30, 40, 50]})

    with pytest.raises(ValidationError, match="Insufficient time series history"):
        run_forecast_pipeline(df, "order_date", "revenue", horizon=7)

def test_forecast_zero_target_mape_safe():
    # Target has zero values; MAPE must not throw ZeroDivisionError
    dates = pd.date_range("2024-01-01", periods=20, freq="D")
    df = pd.DataFrame({"order_date": dates, "revenue": [0.0] * 20})

    result = run_forecast_pipeline(df, "order_date", "revenue", horizon=5)
    assert result.model_evaluations is not None

def test_anomaly_detection_reproducibility():
    # Random state fixed ensures deterministic results
    np.random.seed(42)
    df = pd.DataFrame({
        "feature_1": np.random.normal(50, 5, 100),
        "feature_2": np.random.normal(100, 10, 100),
    })
    # Inject obvious outlier
    df.loc[99, "feature_1"] = 500.0

    res1 = detect_anomalies(df, method="isolation_forest", contamination=0.05)
    res2 = detect_anomalies(df, method="isolation_forest", contamination=0.05)

    assert res1.anomaly_count == res2.anomaly_count
    assert res1.flagged_records[0]["_anomaly_score"] == res2.flagged_records[0]["_anomaly_score"]
