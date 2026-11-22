# DataPilot AI — Machine Learning Methodology & Metrics

## 1. Time Series Forecasting Methodology

### Zero Future Leakage Guarantee
DataPilot AI uses a strict **rolling-origin chronological backtest**. The dataset is never shuffled, and future observations are never visible to candidate models during training:
- **Historical Series**: $y_1, y_2, \dots, y_T$
- **Train Window**: $y_1, \dots, y_{T-h}$
- **Validation Window**: $y_{T-h+1}, \dots, y_T$ where $h$ is the forecast horizon.

### Model Portfolio & Selection
1. **Naive Baseline**: Forecasts the last observed historical value:
   $$\hat{y}_{t+k} = y_t$$
2. **Moving Average Baseline**: Forecasts the rolling historical mean:
   $$\hat{y}_{t+k} = \frac{1}{W} \sum_{i=0}^{W-1} y_{t-i}$$
3. **Exponential Smoothing (ETS)**: Fits additive trend with exponential weighting on historical level and slope.

### Evaluation Metrics
- **Root Mean Squared Error (RMSE)**: Primary model selection criterion:
  $$\text{RMSE} = \sqrt{\frac{1}{h} \sum_{k=1}^h (y_{t+k} - \hat{y}_{t+k})^2}$$
- **Mean Absolute Error (MAE)**:
  $$\text{MAE} = \frac{1}{h} \sum_{k=1}^h |y_{t+k} - \hat{y}_{t+k}|$$
- **Mean Absolute Percentage Error (MAPE)**: Calculated only where actuals are non-zero:
  $$\text{MAPE} = \frac{100}{h} \sum_{k=1}^h \left|\frac{y_{t+k} - \hat{y}_{t+k}}{y_{t+k}}\right|$$

### Honest Limitation Reporting
If candidate statistical models fail to achieve lower RMSE than the Naive or Moving Average baseline, the system explicitly reports:
> *"Candidate models did not beat simple baselines. Recent history may be erratic or non-stationary."*

---

## 2. Anomaly Detection Methodology

### 1. Robust Z-Score (Median Absolute Deviation)
For univariate series with skewed distributions, standard mean/std Z-scores break down. DataPilot uses the Median Absolute Deviation (MAD):
$$\text{MAD} = \text{median}(|x_i - \text{median}(x)|)$$
$$\text{Modified } Z_i = \frac{0.6745 \cdot (x_i - \text{median}(x))}{\text{MAD}}$$
Points where $|Z_i| > 3.5$ are flagged as candidate outliers.

### 2. Multivariate Isolation Forest
For multi-column interactions, DataPilot deploys Scikit-Learn's `IsolationForest` with `random_state=42` to guarantee reproducible scoring:
- Normalizes features via `StandardScaler`.
- Partitions feature space using random recursive splits.
- Anomalies require significantly fewer splits to isolate, resulting in higher anomaly scores.

### Ethical Reporting Policy
All anomaly detection views display the mandatory disclaimer:
> *"An anomaly score is an indicator, not proof of fraud or error."*
