import math
from typing import Dict, Any, List, Optional, Tuple
import pandas as pd
import numpy as np
from app.schemas.ml import ForecastPoint, ModelEvaluation, ForecastResult
from app.core.errors import ValidationError

_HOLT_ALPHAS = [i / 10 for i in range(1, 10)]
_HOLT_BETAS = [i / 20 for i in range(0, 11)]


def _run_holt(values: np.ndarray, alpha: float, beta: float):
    """Holt's linear trend (ETS(A,A,N)) one-step-ahead pass over the series."""
    level = float(values[0])
    trend = float(values[1] - values[0]) if len(values) > 1 else 0.0
    preds = np.empty(max(len(values) - 1, 0))
    for i in range(1, len(values)):
        forecast = level + trend
        preds[i - 1] = forecast
        error = float(values[i]) - forecast
        level = forecast + alpha * error
        trend = trend + beta * error
    return preds, level, trend


def fit_holt_linear(values):
    """Fits Holt's linear trend by grid-searching smoothing parameters on SSE."""
    series = np.asarray(values, dtype=float)
    best_sse = None
    best_level = float(series[0]) if len(series) else 0.0
    best_trend = 0.0
    for alpha in _HOLT_ALPHAS:
        for beta in _HOLT_BETAS:
            preds, level, trend = _run_holt(series, alpha, beta)
            sse = float(np.sum((series[1:] - preds) ** 2)) if len(preds) else 0.0
            if best_sse is None or sse < best_sse:
                best_sse = sse
                best_level = level
                best_trend = trend
    return best_level, best_trend


def forecast_holt_linear(values, steps: int) -> np.ndarray:
    level, trend = fit_holt_linear(values)
    return np.array([level + h * trend for h in range(1, steps + 1)], dtype=float)


def run_forecast_pipeline(
    df: pd.DataFrame,
    date_column: str,
    target_column: str,
    horizon: int = 14,
    frequency: Optional[str] = None,
    aggregation: str = "sum"
) -> ForecastResult:
    if date_column not in df.columns:
        raise ValidationError(f"Date column '{date_column}' not found in dataset")
    if target_column not in df.columns:
        raise ValidationError(f"Target column '{target_column}' not found in dataset")

    # Clean and parse dates
    ts_df = df[[date_column, target_column]].dropna().copy()
    ts_df[date_column] = pd.to_datetime(ts_df[date_column], errors="coerce")
    ts_df = ts_df.dropna(subset=[date_column])
    ts_df = ts_df.sort_values(by=date_column)

    if ts_df.empty:
        raise ValidationError("No valid date/target rows found for forecasting")

    # Set datetime index
    ts_df = ts_df.set_index(date_column)

    # Detect or apply frequency
    inferred_freq = frequency
    if not inferred_freq:
        inferred_freq = pd.infer_freq(ts_df.index) or "D"

    # Aggregate to frequency
    if aggregation == "mean":
        resampled = ts_df[target_column].resample(inferred_freq).mean()
    else:
        resampled = ts_df[target_column].resample(inferred_freq).sum()

    # Fill missing periods with forward fill then 0
    resampled = resampled.ffill().fillna(0)
    series = resampled.values
    n = len(series)

    # Minimum history requirement: max(24 seasonal, 12, 3 * horizon)
    min_required = max(12, 3 * horizon)
    limitations: List[str] = []

    if n < 12:
        raise ValidationError(f"Insufficient time series history. Found {n} observations, minimum 12 required.")

    if n < min_required:
        limitations.append(f"History length ({n}) is below recommended 3x horizon ({min_required}). Confidence intervals are wider.")

    # Chronological train/test split for backtesting (no leakage!)
    test_size = min(horizon, max(3, int(n * 0.2)))
    train_series = series[:-test_size]
    test_series = series[-test_size:]

    model_evals: List[ModelEvaluation] = []

    # 1. Baseline: Naive (last observed value)
    naive_pred = np.full(test_size, train_series[-1])
    naive_mae = float(np.mean(np.abs(test_series - naive_pred)))
    naive_rmse = float(np.sqrt(np.mean((test_series - naive_pred) ** 2)))
    naive_mape = float(np.mean(np.abs((test_series - naive_pred) / np.where(test_series != 0, test_series, 1e-6)))) * 100
    model_evals.append(ModelEvaluation(model_name="Naive Baseline", mae=round(naive_mae, 2), rmse=round(naive_rmse, 2), mape=round(naive_mape, 2)))

    # 2. Baseline: Moving Average
    window = min(7, len(train_series))
    ma_val = np.mean(train_series[-window:])
    ma_pred = np.full(test_size, ma_val)
    ma_mae = float(np.mean(np.abs(test_series - ma_pred)))
    ma_rmse = float(np.sqrt(np.mean((test_series - ma_pred) ** 2)))
    ma_mape = float(np.mean(np.abs((test_series - ma_pred) / np.where(test_series != 0, test_series, 1e-6)))) * 100
    model_evals.append(ModelEvaluation(model_name="Moving Average Baseline", mae=round(ma_mae, 2), rmse=round(ma_rmse, 2), mape=round(ma_mape, 2)))

    # 3. Candidate: Exponential Smoothing (Holt's linear trend)
    ets_pred = None
    try:
        ets_pred = forecast_holt_linear(train_series, test_size)
        ets_mae = float(np.mean(np.abs(test_series - ets_pred)))
        ets_rmse = float(np.sqrt(np.mean((test_series - ets_pred) ** 2)))
        ets_mape = float(np.mean(np.abs((test_series - ets_pred) / np.where(test_series != 0, test_series, 1e-6)))) * 100
        model_evals.append(ModelEvaluation(model_name="Exponential Smoothing (ETS)", mae=round(ets_mae, 2), rmse=round(ets_rmse, 2), mape=round(ets_mape, 2)))
    except Exception:
        pass

    # Choose best model by lowest backtest RMSE
    best_eval = min(model_evals, key=lambda m: m.rmse)
    for m in model_evals:
        if m.model_name == best_eval.model_name:
            m.is_best = True

    if "Baseline" in best_eval.model_name:
        limitations.append("Candidate models did not beat simple baselines. Recent history may be erratic or non-stationary.")

    # Refit best model on FULL series and forecast future points
    forecast_values = []
    if best_eval.model_name == "Exponential Smoothing (ETS)":
        try:
            forecast_values = forecast_holt_linear(series, horizon).tolist()
        except Exception:
            forecast_values = np.full(horizon, series[-1]).tolist()
    elif best_eval.model_name == "Moving Average Baseline":
        forecast_values = np.full(horizon, np.mean(series[-window:])).tolist()
    else:
        forecast_values = np.full(horizon, series[-1]).tolist()

    # Generate future dates
    last_date = resampled.index[-1]
    future_dates = pd.date_range(start=last_date, periods=horizon + 1, freq=inferred_freq)[1:]

    std_err = best_eval.rmse if best_eval.rmse > 0 else float(np.std(series) or 1.0)
    forecast_points: List[ForecastPoint] = []
    for d, val in zip(future_dates, forecast_values):
        forecast_points.append(
            ForecastPoint(
                date=d.strftime("%Y-%m-%d"),
                forecast=round(float(val), 2),
                lower_bound=round(float(max(0, val - 1.96 * std_err)), 2),
                upper_bound=round(float(val + 1.96 * std_err), 2)
            )
        )

    # Historical points
    history_points = [
        {"date": d.strftime("%Y-%m-%d"), "actual": round(float(v), 2)}
        for d, v in zip(resampled.index, series)
    ]

    return ForecastResult(
        date_column=date_column,
        target_column=target_column,
        frequency=str(inferred_freq),
        history_points=history_points[-60:], # Return last 60 actuals
        forecast_points=forecast_points,
        model_evaluations=model_evals,
        best_model=best_eval.model_name,
        limitations=limitations
    )
