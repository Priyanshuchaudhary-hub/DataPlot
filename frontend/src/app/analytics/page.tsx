"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset, QueryResult, QueryHistoryItem } from "@/types";
import {
  Sparkles,
  Send,
  Database,
  Code2,
  Table as TableIcon,
  BarChart3,
  BookmarkPlus,
  AlertTriangle,
  History,
  Clock,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

// Plotly dynamic import with no SSR
const Plot = dynamic<any>(() => import("react-plotly.js"), { ssr: false, loading: () => <div className="h-64 flex items-center justify-center text-xs text-slate-400">Loading interactive visualization...</div> });

export default function AnalyticsPage() {
  const { activeWorkspaceId } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSql, setShowSql] = useState(true);
  const [activeView, setActiveView] = useState<"table" | "chart">("chart");
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [history, setHistory] = useState<QueryHistoryItem[]>([]);
  const [saveTitle, setSaveTitle] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!activeWorkspaceId) return;

    const loadInitial = async () => {
      try {
        const ds = await apiRequest<Dataset[]>("/datasets");
        setDatasets(ds || []);
        if (ds && ds.length > 0) {
          setSelectedDatasetId(ds[0].id);
        }
      } catch {
        setDatasets([]);
      }
    };

    loadInitial();
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!selectedDatasetId) return;

    const loadDatasetData = async () => {
      try {
        const [sugg, hist] = await Promise.all([
          apiRequest<{ suggestions: string[] }>(`/analytics/suggestions?dataset_id=${selectedDatasetId}`).catch(() => ({ suggestions: [] })),
          apiRequest<QueryHistoryItem[]>(`/analytics/history?dataset_id=${selectedDatasetId}`).catch(() => []),
        ]);
        setSuggestions(sugg.suggestions || []);
        setHistory(hist || []);
      } catch {
        // Fallback
      }
    };

    loadDatasetData();
  }, [selectedDatasetId]);

  const handleAsk = async (qText?: string) => {
    const askQ = qText || question;
    if (!askQ.trim() || !selectedDatasetId) return;

    setLoading(true);
    setSaveSuccess(false);
    try {
      const res = await apiRequest<QueryResult>("/analytics/ask", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDatasetId,
          question: askQ.trim(),
        }),
      });
      setQueryResult(res);
      if (res.chart_spec) {
        setActiveView("chart");
      } else {
        setActiveView("table");
      }
      setQuestion("");
      // Refresh history
      const hist = await apiRequest<QueryHistoryItem[]>(`/analytics/history?dataset_id=${selectedDatasetId}`).catch(() => []);
      setHistory(hist || []);
    } catch (err: any) {
      alert(err.message || "Query failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveChart = async () => {
    if (!queryResult || !queryResult.chart_spec || !selectedDatasetId) return;
    try {
      await apiRequest("/charts", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDatasetId,
          title: saveTitle || queryResult.chart_spec.title || "Analytics Chart",
          chart_type: queryResult.chart_spec.type,
          config_json: queryResult.chart_spec,
          source_sql: queryResult.sql,
        }),
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      alert(err.message || "Failed to save chart");
    }
  };

  // Convert chart_spec to Plotly data
  const renderPlotlyData = () => {
    if (!queryResult || !queryResult.chart_spec) return null;
    const spec = queryResult.chart_spec;
    const xVals = queryResult.rows.map((r) => r[spec.x || queryResult.columns[0]]);
    const yVals = queryResult.rows.map((r) => r[spec.y || queryResult.columns[1]]);

    let plotType: any = "bar";
    if (spec.type === "line") plotType = "scatter";
    if (spec.type === "pie") {
      return [
        {
          labels: xVals,
          values: yVals,
          type: "pie",
          marker: { colors: ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ec4899", "#6366f1"] },
        },
      ];
    }

    return [
      {
        x: xVals,
        y: yVals,
        type: plotType,
        mode: spec.type === "line" ? "lines+markers" : undefined,
        marker: { color: "#10b981" },
        line: { color: "#10b981", width: 2 },
      },
    ];
  };

  return (
    <AppShell>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Main Chat & Analytics Area */}
        <div className="lg:col-span-3 space-y-6">
          {/* Header & Dataset Picker */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-6 w-6 text-emerald-600" /> AI Business Analyst
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Ask questions in English. DataPilot translates to hardened DuckDB SQL with 100% AST safety validation.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Dataset:</label>
              <select
                value={selectedDatasetId}
                onChange={(e) => setSelectedDatasetId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-emerald-500"
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.row_count.toLocaleString()} rows)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Question Input */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask any question about your data (e.g. 'Show total sales by product category')"
                className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={loading || !question.trim() || !selectedDatasetId}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-lg transition shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {loading ? "Analyzing..." : "Ask"}
              </button>
            </form>

            {/* Smart Suggestions */}
            {suggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 items-center">
                <span className="text-[11px] font-semibold text-slate-400 uppercase mr-1">Suggested:</span>
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAsk(s)}
                    className="text-xs px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-full text-slate-600 border border-slate-200 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Query Results Display */}
          {queryResult && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Question Header & Timing */}
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/50">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{queryResult.question || "Analytical Query"}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Executed in <b>{queryResult.execution_ms}ms</b> • {queryResult.row_count.toLocaleString()} rows returned
                    {queryResult.truncated && " • Truncated to 1,000 max rows"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowSql(!showSql)}
                    className="px-2.5 py-1 bg-white border border-slate-200 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    {showSql ? "Hide SQL" : "Show SQL"}
                  </button>

                  {queryResult.chart_spec && (
                    <div className="flex bg-slate-200 p-0.5 rounded text-xs">
                      <button
                        onClick={() => setActiveView("chart")}
                        className={`px-2 py-0.5 rounded font-medium transition ${
                          activeView === "chart" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                        }`}
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setActiveView("table")}
                        className={`px-2 py-0.5 rounded font-medium transition ${
                          activeView === "table" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                        }`}
                      >
                        <TableIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Status alerts */}
              {queryResult.status !== "success" && (
                <div className="p-4 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{queryResult.explanation || queryResult.warnings[0] || "Query could not be executed directly."}</span>
                </div>
              )}

              {/* SQL Block */}
              {showSql && queryResult.sql && (
                <div className="p-4 bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto border-b border-slate-800">
                  <pre>{queryResult.sql}</pre>
                </div>
              )}

              {/* Business Insight Narrative */}
              {queryResult.explanation && queryResult.status === "success" && (
                <div className="p-4 bg-emerald-50/70 border-b border-emerald-100 text-xs text-emerald-950 font-medium">
                  💡 <b>Insight:</b> {queryResult.explanation}
                </div>
              )}

              {/* Chart View */}
              {activeView === "chart" && queryResult.chart_spec && (
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-bold text-slate-800">{queryResult.chart_spec.title}</h4>
                    <button
                      onClick={handleSaveChart}
                      className="px-3 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 text-xs font-semibold rounded transition flex items-center gap-1"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {saveSuccess ? "Saved to Dashboard!" : "Save Chart"}
                    </button>
                  </div>
                  <div className="w-full h-80">
                    <Plot
                      data={renderPlotlyData() || []}
                      layout={{
                        autosize: true,
                        margin: { l: 50, r: 20, t: 30, b: 50 },
                        paper_bgcolor: "transparent",
                        plot_bgcolor: "transparent",
                        xaxis: { gridcolor: "#f1f5f9" },
                        yaxis: { gridcolor: "#f1f5f9" },
                      }}
                      useResizeHandler
                      className="w-full h-full"
                    />
                  </div>
                </div>
              )}

              {/* Table View */}
              {activeView === "table" && (
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                      <tr>
                        {queryResult.columns.map((c) => (
                          <th key={c} className="px-4 py-2.5 whitespace-nowrap">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {queryResult.rows.slice(0, 100).map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/60">
                          {queryResult.columns.map((c) => (
                            <td key={c} className="px-4 py-2 whitespace-nowrap text-slate-800">
                              {String(row[c] ?? "")}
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

        {/* Query History Sidebar */}
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" /> Recent Questions
            </h3>

            {history.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No questions asked yet.</p>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => handleAsk(h.question)}
                    className="w-full text-left p-2.5 rounded-lg border border-slate-100 hover:border-emerald-300 hover:bg-emerald-50/20 transition group"
                  >
                    <p className="text-xs font-medium text-slate-800 group-hover:text-emerald-700 line-clamp-2">
                      {h.question}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
                      <span className="capitalize">{h.status}</span>
                      <span>{h.execution_ms ? `${h.execution_ms}ms` : ""}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
