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
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

const Plot = dynamic<any>(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => (
    <div className="h-64 flex items-center justify-center text-xs text-[#77718A]">
      Loading ML visualization...
    </div>
  ),
});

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
        const prev = await apiRequest<{ columns: string[] }>(
          `/datasets/${selectedDatasetId}/preview?page=1&page_size=1`
        );
        setColumns(prev.columns || []);
        // Autodetect date and target
        const dCandidate = prev.columns.find(
          (c) => c.includes("date") || c.includes("time") || c.includes("day")
        );
        const tCandidate = prev.columns.find(
          (c) =>
            c.includes("revenue") ||
            c.includes("amount") ||
            c.includes("sales") ||
            c.includes("total")
        );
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
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] flex items-center gap-2.5 tracking-tight">
              <TrendingUp className="h-6 w-6 text-[#8B6CE8]" /> Statistical Machine Learning
            </h1>
            <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-xl">
              Chronological backtesting, baseline comparisons, and multivariate anomaly detection with zero future data leakage.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-[#F8F6FF] px-3.5 py-2 rounded-2xl border border-[#E9E2FF]">
            <label className="text-xs font-bold text-[#77718A] uppercase">Dataset:</label>
            <select
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#1E1B2E] focus:outline-none"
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
        <div className="border-b border-[#E9E2FF] flex gap-6 text-sm font-semibold text-[#77718A]">
          <button
            onClick={() => setActiveTab("forecast")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "forecast"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <TrendingUp className="h-4 w-4" /> Time Series Forecasting
          </button>
          <button
            onClick={() => setActiveTab("anomaly")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "anomaly"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <AlertOctagon className="h-4 w-4" /> Anomaly Detection
          </button>
        </div>

        {/* Forecast Tab */}
        {activeTab === "forecast" && (
          <div className="space-y-8">
            {/* Control Panel */}
            <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
              <h3 className="text-base font-bold text-[#1E1B2E] mb-4">
                Forecasting Configuration
              </h3>
              {forecastError && (
                <div className="mb-5 p-3.5 bg-[#E05252]/10 text-[#E05252] text-xs font-semibold rounded-2xl">
                  {forecastError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                    Date Column
                  </label>
                  <select
                    value={dateCol}
                    onChange={(e) => setDateCol(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                    Target Metric
                  </label>
                  <select
                    value={targetCol}
                    onChange={(e) => setTargetCol(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                    Horizon (Periods)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={horizon}
                    onChange={(e) => setHorizon(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                  />
                </div>

                <div className="flex items-end">
                  <PrimaryButton
                    onClick={handleRunForecast}
                    loading={forecastLoading}
                    disabled={!selectedDatasetId || !dateCol || !targetCol}
                    icon={<Play className="h-4 w-4" />}
                    className="w-full py-2.5 h-10 text-xs font-bold"
                  >
                    Run Forecast
                  </PrimaryButton>
                </div>
              </div>
            </div>

            {/* Forecast Visualizations */}
            {forecastResult && (
              <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-[#1E1B2E]">
                      Forecast Projection ({forecastResult.frequency} Frequency)
                    </h3>
                    <p className="text-xs text-[#77718A] mt-1">
                      Projected with 95% Confidence Bounds • Best Model Selected:{" "}
                      <b className="text-[#8B6CE8]">{forecastResult.best_model}</b>
                    </p>
                  </div>
                  <Badge variant="primary">
                    Model: {forecastResult.best_model}
                  </Badge>
                </div>

                <div className="w-full h-88">
                  <Plot
                    data={[
                      {
                        x: forecastResult.history_points.map((p: any) => p[forecastResult.date_column]),
                        y: forecastResult.history_points.map((p: any) => p[forecastResult.target_column]),
                        type: "scatter",
                        mode: "lines",
                        name: "Historical Data",
                        line: { color: "#77718A", width: 2 },
                      },
                      {
                        x: forecastResult.forecast_points.map((p) => p.date),
                        y: forecastResult.forecast_points.map((p) => p.forecast),
                        type: "scatter",
                        mode: "lines+markers",
                        name: "AI Forecast",
                        line: { color: "#A58AF8", width: 2.5 },
                        marker: { color: "#8B6CE8", size: 5 },
                      },
                      {
                        x: forecastResult.forecast_points
                          .map((p) => p.date)
                          .concat(forecastResult.forecast_points.map((p) => p.date).reverse()),
                        y: forecastResult.forecast_points
                          .map((p) => p.upper_bound ?? p.forecast)
                          .concat(
                            forecastResult.forecast_points
                              .map((p) => p.lower_bound ?? p.forecast)
                              .reverse()
                          ),
                        fill: "toself",
                        fillcolor: "rgba(165, 138, 248, 0.15)",
                        line: { color: "transparent" },
                        name: "95% Confidence Band",
                        showlegend: true,
                        type: "scatter",
                      },
                    ]}
                    layout={{
                      autosize: true,
                      margin: { l: 50, r: 20, t: 20, b: 50 },
                      paper_bgcolor: "transparent",
                      plot_bgcolor: "transparent",
                      font: { family: "inherit", color: "#77718A" },
                      xaxis: { gridcolor: "#F3EEFF" },
                      yaxis: { gridcolor: "#F3EEFF" },
                    }}
                    useResizeHandler
                    className="w-full h-full"
                  />
                </div>

                {/* Model Evaluation Table */}
                <div className="pt-4 border-t border-[#E9E2FF]">
                  <h4 className="text-xs font-bold text-[#77718A] uppercase mb-3">
                    Model Backtesting Evaluations
                  </h4>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8F6FF] text-[#77718A] font-semibold uppercase border-b border-[#E9E2FF]">
                      <tr>
                        <th className="px-5 py-2.5">Model</th>
                        <th className="px-5 py-2.5">MAE</th>
                        <th className="px-5 py-2.5">RMSE</th>
                        <th className="px-5 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9E2FF]/60 font-mono">
                      {forecastResult.model_evaluations.map((m) => (
                        <tr
                          key={m.model_name}
                          className={m.is_best ? "bg-[#F3EEFF]/50 font-bold" : ""}
                        >
                          <td className="px-5 py-2.5 text-[#1E1B2E]">{m.model_name}</td>
                          <td className="px-5 py-2.5 text-[#77718A]">{m.mae.toFixed(2)}</td>
                          <td className="px-5 py-2.5 text-[#77718A]">{m.rmse.toFixed(2)}</td>
                          <td className="px-5 py-2.5 font-sans">
                            {m.is_best ? (
                              <Badge variant="primary" size="sm">
                                Best Model
                              </Badge>
                            ) : (
                              <span className="text-[#77718A]">Evaluated</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Anomaly Tab */}
        {activeTab === "anomaly" && (
          <div className="space-y-8">
            <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
              <h3 className="text-base font-bold text-[#1E1B2E] mb-4">
                Multivariate Anomaly Detection
              </h3>
              <div className="flex flex-col sm:flex-row gap-4 items-end">
                <div className="flex-1 w-full">
                  <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                    Detection Algorithm
                  </label>
                  <select
                    value={anomalyMethod}
                    onChange={(e) => setAnomalyMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                  >
                    <option value="isolation_forest">Isolation Forest (Multivariate Scikit-Learn)</option>
                    <option value="iqr">Robust IQR / Median-MAD Outliers</option>
                  </select>
                </div>
                <PrimaryButton
                  onClick={handleRunAnomaly}
                  loading={anomalyLoading}
                  disabled={!selectedDatasetId}
                  icon={<AlertOctagon className="h-4 w-4" />}
                  className="py-2.5 h-10 text-xs font-bold"
                >
                  Detect Anomalies
                </PrimaryButton>
              </div>
            </div>

            {anomalyResult && (
              <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="p-5 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF]">
                    <p className="text-xs font-semibold text-[#77718A] uppercase">Total Records Scanned</p>
                    <p className="text-2xl font-bold text-[#1E1B2E] mt-1">{anomalyResult.total_records.toLocaleString()}</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF]">
                    <p className="text-xs font-semibold text-[#77718A] uppercase">Flagged Anomalies</p>
                    <p className="text-2xl font-bold text-[#E05252] mt-1">{anomalyResult.anomaly_count}</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF]">
                    <p className="text-xs font-semibold text-[#77718A] uppercase">Contamination Ratio</p>
                    <p className="text-2xl font-bold text-[#8B6CE8] mt-1">{anomalyResult.anomaly_percentage}%</p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F3EEFF] border border-[#E9E2FF] text-xs text-[#1E1B2E] leading-relaxed">
                  <b>Method Summary:</b> {anomalyResult.summary}
                </div>

                {anomalyResult.flagged_records.length > 0 && (
                  <div className="overflow-x-auto max-h-80 border border-[#E9E2FF] rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8F6FF] text-[#77718A] font-semibold uppercase sticky top-0 border-b border-[#E9E2FF]">
                        <tr>
                          {Object.keys(anomalyResult.flagged_records[0]).map((k) => (
                            <th key={k} className="px-5 py-3 whitespace-nowrap">
                              {k}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9E2FF]/60 font-mono">
                        {anomalyResult.flagged_records.slice(0, 50).map((r, i) => (
                          <tr key={i} className="hover:bg-[#F8F6FF]/70">
                            {Object.values(r).map((val: any, j) => (
                              <td key={j} className="px-5 py-2 whitespace-nowrap text-[#1E1B2E]">
                                {String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
