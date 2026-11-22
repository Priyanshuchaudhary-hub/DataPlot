"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset, ForecastResult, AnomalyResult } from "@/types";
import {
  TrendingUp,
  AlertOctagon,
  Play,
  Calendar,
  Layers,
  Info,
  ShieldAlert,
} from "lucide-react";

const Plot = dynamic<any>(() => import("react-plotly.js"), { ssr: false, loading: () => <div className="h-64 flex items-center justify-center text-xs text-slate-400">Loading ML visualization...</div> });

export default function IntelligencePage() {
  const { activeWorkspaceId } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"forecast" | "anomaly">("forecast");

  // Forecast state
  const [dateCol, setDateCol] = useState("");
  const [targetCol, setTargetCol] = useState("");
  const [horizon, setHorizon] = useState(14);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastResult, setForecastResult] = useState<ForecastResult | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Anomaly state
  const [anomalyMethod, setAnomalyMethod] = useState("isolation_forest");
  const [anomalyLoading, setAnomalyLoading] = useState(false);
  const [anomalyResult, setAnomalyResult] = useState<AnomalyResult | null>(null);
  const [anomalyError, setAnomalyError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeWorkspaceId) return;

    const loadDs = async () => {
      try {
        const list = await apiRequest<Dataset[]>("/datasets");
        setDatasets(list || []);
        if (list && list.length > 0) {
          setSelectedDatasetId(list[0].id);
        }
      } catch {
        setDatasets([]);
      }
    };

    loadDs();
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!selectedDatasetId) return;

    const loadColumns = async () => {
      try {
        const prev = await apiRequest<{ columns: string[] }>(`/datasets/${selectedDatasetId}/preview?page=1&page_size=1`);
        setColumns(prev.columns || []);
        // Autodetect date and target
        const dCandidate = prev.columns.find((c) => c.includes("date") || c.includes("time") || c.includes("day"));
        const tCandidate = prev.columns.find((c) => c.includes("revenue") || c.includes("amount") || c.includes("sales") || c.includes("total"));
        if (dCandidate) setDateCol(dCandidate);
        if (tCandidate) setTargetCol(tCandidate);
        else if (prev.columns.length > 1) setTargetCol(prev.columns[1]);
      } catch {
        setColumns([]);
      }
    };

    loadColumns();
  }, [selectedDatasetId]);

  const handleRunForecast = async () => {
    if (!selectedDatasetId || !dateCol || !targetCol) return;
    setForecastError(null);
    setForecastLoading(true);

    try {
      const res = await apiRequest<ForecastResult>("/ml/forecast", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDatasetId,
          date_column: dateCol,
          target_column: targetCol,
          horizon: Number(horizon),
        }),
      });
      setForecastResult(res);
    } catch (err: any) {
      setForecastError(err.message || "Forecasting failed");
    } finally {
      setForecastLoading(false);
    }
  };

  const handleRunAnomaly = async () => {
    if (!selectedDatasetId) return;
    setAnomalyError(null);
    setAnomalyLoading(true);

    try {
      const res = await apiRequest<AnomalyResult>("/ml/anomaly", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDatasetId,
          method: anomalyMethod,
        }),
      });
      setAnomalyResult(res);
    } catch (err: any) {
      setAnomalyError(err.message || "Anomaly detection failed");
    } finally {
      setAnomalyLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="h-6 w-6 text-emerald-600" /> Machine Learning Intelligence
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Rigorous statistical forecasting and multivariate anomaly detection with zero future leakage.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 uppercase">Dataset:</label>
            <select
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="border-b border-slate-200 flex gap-6 text-sm font-semibold text-slate-500">
          <button
            onClick={() => setActiveTab("forecast")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "forecast" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <TrendingUp className="h-4 w-4" /> Time Series Forecasting
          </button>
          <button
            onClick={() => setActiveTab("anomaly")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "anomaly" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <AlertOctagon className="h-4 w-4" /> Anomaly Detection
          </button>
        </div>

        {/* Forecast Tab */}
        {activeTab === "forecast" && (
          <div className="space-y-6">
            {/* Control Panel */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">Forecasting Configuration</h3>
              {forecastError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg">{forecastError}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Date Column
                  </label>
                  <select
                    value={dateCol}
                    onChange={(e) => setDateCol(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Target Column (Metric)
                  </label>
                  <select
                    value={targetCol}
                    onChange={(e) => setTargetCol(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Horizon (Periods Ahead)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={horizon}
                    onChange={(e) => setHorizon(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    onClick={handleRunForecast}
                    disabled={forecastLoading || !dateCol || !targetCol}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {forecastLoading ? "Fitting models..." : "Run Forecast"}
                  </button>
                </div>
              </div>
            </div>

            {/* Forecast Chart & Metrics */}
            {forecastResult && (
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        Forecast Projection: {forecastResult.target_column}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Selected Best Model: <span className="font-semibold text-emerald-600">{forecastResult.best_model}</span> • Frequency: {forecastResult.frequency}
                      </p>
                    </div>
                  </div>

                  <div className="w-full h-80">
                    <Plot
                      data={[
                        // Historical actuals
                        {
                          x: forecastResult.history_points.map((p) => p.date),
                          y: forecastResult.history_points.map((p) => p.actual),
                          name: "Historical Actuals",
                          type: "scatter",
                          mode: "lines",
                          line: { color: "#64748b", width: 2 },
                        },
                        // Forecast line
                        {
                          x: forecastResult.forecast_points.map((p) => p.date),
                          y: forecastResult.forecast_points.map((p) => p.forecast),
                          name: "Projected Forecast",
                          type: "scatter",
                          mode: "lines+markers",
                          line: { color: "#10b981", width: 2 },
                          marker: { size: 5 },
                        },
                        // Confidence Upper Bound
                        {
                          x: forecastResult.forecast_points.map((p) => p.date),
                          y: forecastResult.forecast_points.map((p) => p.upper_bound),
                          name: "95% Upper Bound",
                          type: "scatter",
                          mode: "lines",
                          line: { width: 0 },
                          showlegend: false,
                        },
                        // Confidence Lower Bound
                        {
                          x: forecastResult.forecast_points.map((p) => p.date),
                          y: forecastResult.forecast_points.map((p) => p.lower_bound),
                          name: "95% Prediction Interval",
                          type: "scatter",
                          mode: "lines",
                          fill: "tonexty",
                          fillcolor: "rgba(16, 185, 129, 0.15)",
                          line: { width: 0 },
                        },
                      ]}
                      layout={{
                        autosize: true,
                        margin: { l: 50, r: 20, t: 30, b: 50 },
                        paper_bgcolor: "transparent",
                        plot_bgcolor: "transparent",
                        legend: { orientation: "h", y: -0.2 },
                      }}
                      useResizeHandler
                      className="w-full h-full"
                    />
                  </div>
                </div>

                {/* Model Backtest Evaluation Table */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900 mb-3">Chronological Backtest Evaluation</h4>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b">
                      <tr>
                        <th className="px-4 py-2.5">Model</th>
                        <th className="px-4 py-2.5">RMSE</th>
                        <th className="px-4 py-2.5">MAE</th>
                        <th className="px-4 py-2.5">MAPE (%)</th>
                        <th className="px-4 py-2.5">Selection</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono">
                      {forecastResult.model_evaluations.map((m) => (
                        <tr key={m.model_name} className={m.is_best ? "bg-emerald-50/60 font-semibold" : ""}>
                          <td className="px-4 py-2 text-slate-800 font-sans">{m.model_name}</td>
                          <td className="px-4 py-2 text-slate-600">{m.rmse}</td>
                          <td className="px-4 py-2 text-slate-600">{m.mae}</td>
                          <td className="px-4 py-2 text-slate-600">{m.mape ?? "N/A"}%</td>
                          <td className="px-4 py-2 font-sans">
                            {m.is_best ? (
                              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-600 text-white font-bold">
                                BEST MODEL
                              </span>
                            ) : (
                              <span className="text-slate-400">Baseline</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* Limitations Box */}
                  {forecastResult.limitations.length > 0 && (
                    <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <Info className="h-4 w-4 text-amber-600" /> Model Limitations & Assumptions:
                      </p>
                      {forecastResult.limitations.map((lim, i) => (
                        <p key={i}>• {lim}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Anomaly Tab */}
        {activeTab === "anomaly" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm max-w-xl">
              <h3 className="text-base font-bold text-slate-900 mb-4">Anomaly Detection Algorithm</h3>
              {anomalyError && <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded">{anomalyError}</div>}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Detection Method
                  </label>
                  <select
                    value={anomalyMethod}
                    onChange={(e) => setAnomalyMethod(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="isolation_forest">Multivariate Isolation Forest (Unsupervised)</option>
                    <option value="zscore">Robust Z-Score (Median / MAD)</option>
                    <option value="iqr">Interquartile Range (Tukey's Fences)</option>
                  </select>
                </div>

                <button
                  onClick={handleRunAnomaly}
                  disabled={anomalyLoading}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition shadow-sm flex items-center gap-1.5"
                >
                  <Play className="h-3.5 w-3.5" />
                  {anomalyLoading ? "Scanning dataset..." : "Detect Anomalies"}
                </button>
              </div>
            </div>

            {/* Anomaly Results */}
            {anomalyResult && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-semibold text-slate-500 uppercase">Flagged Records</p>
                    <p className="text-3xl font-black text-red-600 mt-1">{anomalyResult.anomaly_count}</p>
                    <p className="text-xs text-slate-400 mt-1">{anomalyResult.anomaly_percentage}% of total dataset</p>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-semibold text-slate-500 uppercase">Method Used</p>
                    <p className="text-lg font-bold text-slate-800 mt-1 capitalize">{anomalyResult.method.replace("_", " ")}</p>
                    <p className="text-xs text-slate-400 mt-1">{anomalyResult.summary}</p>
                  </div>

                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-xs font-semibold text-slate-500 uppercase">Ethical Disclaimer</p>
                    <p className="text-xs text-slate-600 mt-2 italic flex items-start gap-1.5">
                      <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      {anomalyResult.disclaimer}
                    </p>
                  </div>
                </div>

                {/* Flagged Records Table */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">Highest Anomaly Score Records</h4>
                  </div>
                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Score</th>
                          {columns.slice(0, 6).map((c) => (
                            <th key={c} className="px-4 py-2.5">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {anomalyResult.flagged_records.map((r, i) => (
                          <tr key={i} className="hover:bg-red-50/30">
                            <td className="px-4 py-2 font-bold text-red-600">{r._anomaly_score}</td>
                            {columns.slice(0, 6).map((c) => (
                              <td key={c} className="px-4 py-2 whitespace-nowrap text-slate-800">
                                {String(r[c] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
