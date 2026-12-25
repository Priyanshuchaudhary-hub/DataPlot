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
  CheckCircle2,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

// Plotly dynamic import with no SSR
const Plot = dynamic<any>(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => (
    <div className="h-64 flex items-center justify-center text-xs text-[#77718A]">
      Loading interactive visualization...
    </div>
  ),
});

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
          apiRequest<{ suggestions: string[] }>(
            `/analytics/suggestions?dataset_id=${selectedDatasetId}`
          ).catch(() => ({ suggestions: [] })),
          apiRequest<QueryHistoryItem[]>(
            `/analytics/history?dataset_id=${selectedDatasetId}`
          ).catch(() => []),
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
      const hist = await apiRequest<QueryHistoryItem[]>(
        `/analytics/history?dataset_id=${selectedDatasetId}`
      ).catch(() => []);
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
          config_json: {
            ...queryResult.chart_spec,
            rows: queryResult.rows,
            columns: queryResult.columns,
          },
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
          marker: {
            colors: ["#A58AF8", "#B199FA", "#8B6CE8", "#D3C2FD", "#7552D8", "#5E37BF"],
          },
        },
      ];
    }

    return [
      {
        x: xVals,
        y: yVals,
        type: plotType,
        mode: spec.type === "line" ? "lines+markers" : undefined,
        marker: { color: "#A58AF8" },
        line: { color: "#8B6CE8", width: 2.5 },
      },
    ];
  };

  return (
    <AppShell>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Main Analytics Area */}
        <div className="lg:col-span-3 space-y-8">
          {/* Header & Dataset Picker */}
          <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] flex items-center gap-2.5 tracking-tight">
                <Sparkles className="h-6 w-6 text-[#8B6CE8]" /> AI Conversational Analytics
              </h1>
              <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-xl">
                Ask questions in plain English. Translated to hardened DuckDB SQL with 100% AST allowlist validation.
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
                    {d.name} ({d.row_count.toLocaleString()} rows)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Question Input Box */}
          <div className="bg-white p-6 sm:p-7 rounded-3xl border border-[#E9E2FF] shadow-card">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask any business question (e.g. 'Show total revenue by category in descending order')"
                className="flex-1 px-4 py-3 bg-[#F8F6FF] border border-[#E9E2FF] rounded-2xl text-sm text-[#1E1B2E] placeholder:text-[#77718A]/60 focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20 transition-all shadow-subtle"
              />
              <PrimaryButton
                type="submit"
                loading={loading}
                disabled={!question.trim() || !selectedDatasetId}
                icon={<Send className="h-4 w-4" />}
                className="px-6 py-3 h-12 text-sm font-bold shrink-0"
              >
                Ask AI
              </PrimaryButton>
            </form>

            {/* Smart Suggestions */}
            {suggestions.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#E9E2FF]/60 flex flex-wrap gap-2 items-center">
                <span className="text-[11px] font-bold text-[#77718A] uppercase mr-1">
                  Suggested:
                </span>
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAsk(s)}
                    className="text-xs px-3 py-1.5 bg-[#F8F6FF] hover:bg-[#F3EEFF] text-[#1E1B2E] hover:text-[#8B6CE8] rounded-full border border-[#E9E2FF] transition-all hover:border-[#A58AF8] shadow-xs"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Query Results Display */}
          {queryResult && (
            <div className="bg-white rounded-3xl border border-[#E9E2FF] shadow-card overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Question Header & Timing */}
              <div className="p-6 border-b border-[#E9E2FF] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8F6FF]">
                <div>
                  <h3 className="text-base font-bold text-[#1E1B2E]">
                    {queryResult.question || "Analytical Query"}
                  </h3>
                  <p className="text-xs text-[#77718A] mt-1 flex items-center gap-2">
                    <span>
                      Executed in <b className="text-[#8B6CE8]">{queryResult.execution_ms}ms</b>
                    </span>
                    <span>•</span>
                    <span>{queryResult.row_count.toLocaleString()} rows returned</span>
                    {queryResult.truncated && <span>• (Truncated to 1,000 max rows)</span>}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <SecondaryButton
                    size="sm"
                    icon={<Code2 className="h-3.5 w-3.5" />}
                    onClick={() => setShowSql(!showSql)}
                  >
                    {showSql ? "Hide SQL" : "Show SQL"}
                  </SecondaryButton>

                  {queryResult.chart_spec && (
                    <div className="flex bg-[#F3EEFF] p-1 rounded-xl border border-[#E9E2FF] text-xs">
                      <button
                        onClick={() => setActiveView("chart")}
                        className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                          activeView === "chart"
                            ? "bg-white text-[#8B6CE8] shadow-xs"
                            : "text-[#77718A] hover:text-[#1E1B2E]"
                        }`}
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setActiveView("table")}
                        className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                          activeView === "table"
                            ? "bg-white text-[#8B6CE8] shadow-xs"
                            : "text-[#77718A] hover:text-[#1E1B2E]"
                        }`}
                      >
                        <TableIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Status Alert */}
              {queryResult.status !== "success" && (
                <div className="p-4 bg-[#E9A23B]/10 border-b border-[#E9A23B]/20 text-xs font-medium text-[#E9A23B] flex items-center gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {queryResult.explanation ||
                      queryResult.warnings[0] ||
                      "Query could not be executed directly."}
                  </span>
                </div>
              )}

              {/* SQL Block */}
              {showSql && queryResult.sql && (
                <div className="p-5 bg-[#1E1B2E] text-[#B199FA] font-mono text-xs overflow-x-auto border-b border-[#E9E2FF]">
                  <pre>{queryResult.sql}</pre>
                </div>
              )}

              {/* Business Insight Narrative */}
              {queryResult.explanation && queryResult.status === "success" && (
                <div className="p-5 bg-[#F3EEFF] border-b border-[#E9E2FF] text-xs text-[#1E1B2E] font-medium leading-relaxed flex items-start gap-2.5">
                  <span className="text-base leading-none">💡</span>
                  <div>
                    <span className="font-bold text-[#8B6CE8]">Executive Summary: </span>
                    {queryResult.explanation}
                  </div>
                </div>
              )}

              {/* Chart View */}
              {activeView === "chart" && queryResult.chart_spec && (
                <div className="p-7">
                  <div className="flex items-center justify-between mb-5">
                    <h4 className="text-sm font-bold text-[#1E1B2E]">
                      {queryResult.chart_spec.title}
                    </h4>
                    <SecondaryButton
                      size="sm"
                      icon={<BookmarkPlus className="h-3.5 w-3.5" />}
                      onClick={handleSaveChart}
                    >
                      {saveSuccess ? "Saved to Dashboard!" : "Save Chart"}
                    </SecondaryButton>
                  </div>
                  <div className="w-full h-80">
                    <Plot
                      data={renderPlotlyData() || []}
                      layout={{
                        autosize: true,
                        margin: { l: 50, r: 20, t: 30, b: 50 },
                        paper_bgcolor: "transparent",
                        plot_bgcolor: "transparent",
                        font: { family: "inherit", color: "#77718A" },
                        xaxis: { gridcolor: "#F3EEFF", zerolinecolor: "#E9E2FF" },
                        yaxis: { gridcolor: "#F3EEFF", zerolinecolor: "#E9E2FF" },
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
                    <thead className="bg-[#F8F6FF] sticky top-0 border-b border-[#E9E2FF] text-[#77718A] font-semibold uppercase">
                      <tr>
                        {queryResult.columns.map((c) => (
                          <th key={c} className="px-5 py-3 whitespace-nowrap">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9E2FF]/60 font-mono">
                      {queryResult.rows.slice(0, 100).map((row, i) => (
                        <tr key={i} className="hover:bg-[#F8F6FF]/60 transition-colors">
                          {queryResult.columns.map((c) => (
                            <td key={c} className="px-5 py-2.5 whitespace-nowrap text-[#1E1B2E]">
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
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-[#E9E2FF] shadow-card">
            <h3 className="text-sm font-bold text-[#1E1B2E] mb-4 flex items-center gap-2">
              <History className="h-4 w-4 text-[#8B6CE8]" /> Recent Questions
            </h3>

            {history.length === 0 ? (
              <p className="text-xs text-[#77718A] py-8 text-center">
                No questions asked yet in this workspace.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => handleAsk(h.question)}
                    className="w-full text-left p-3 rounded-2xl border border-[#E9E2FF] hover:border-[#A58AF8] hover:bg-[#F8F6FF] transition-all group"
                  >
                    <p className="text-xs font-semibold text-[#1E1B2E] group-hover:text-[#8B6CE8] line-clamp-2 transition-colors">
                      {h.question}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[#77718A] mt-2">
                      <span className="capitalize font-mono">{h.status}</span>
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
