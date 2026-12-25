"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { SavedChart } from "@/types";
import { PieChart, Trash2, Plus, Code2, Sparkles, ArrowRight } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import Link from "next/link";

const Plot = dynamic<any>(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => (
    <div className="h-48 flex items-center justify-center text-xs text-[#77718A]">
      Loading chart visualization...
    </div>
  ),
});

export default function DashboardsPage() {
  const { activeWorkspaceId } = useAuth();
  const [charts, setCharts] = useState<SavedChart[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCharts = async () => {
    try {
      setLoading(true);
      const list = await apiRequest<SavedChart[]>("/charts");
      setCharts(list || []);
    } catch {
      setCharts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeWorkspaceId) fetchCharts();
  }, [activeWorkspaceId]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this chart from dashboard?")) return;
    try {
      await apiRequest(`/charts/${id}`, { method: "DELETE" });
      fetchCharts();
    } catch (err: any) {
      alert(err.message || "Failed to delete chart");
    }
  };

  const renderPlotlyData = (c: SavedChart) => {
    const cfg = c.config_json || {};
    const rows = cfg.rows || [];
    if (!rows || rows.length === 0) return null;

    const xCol = cfg.x || (cfg.columns && cfg.columns[0]);
    const yCol = cfg.y || (cfg.columns && cfg.columns[1]);

    const xVals = rows.map((r: any) => r[xCol]);
    const yVals = rows.map((r: any) => r[yCol]);

    if (c.chart_type === "pie" || cfg.type === "pie") {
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

    const isLine = c.chart_type === "line" || cfg.type === "line";
    return [
      {
        x: xVals,
        y: yVals,
        type: isLine ? "scatter" : (c.chart_type as any) || "bar",
        mode: isLine ? "lines+markers" : undefined,
        marker: { color: "#A58AF8" },
        line: isLine ? { color: "#8B6CE8", width: 2.5 } : undefined,
      },
    ];
  };

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] flex items-center gap-2.5 tracking-tight">
              <PieChart className="h-6 w-6 text-[#8B6CE8]" /> Interactive Dashboards
            </h1>
            <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-xl">
              Visual KPIs and charts curated directly from conversational queries and analytical exploration.
            </p>
          </div>
          <Link href="/analytics">
            <PrimaryButton icon={<Sparkles className="h-4 w-4" />}>
              Create New Chart
            </PrimaryButton>
          </Link>
        </div>

        {loading ? (
          <div className="py-24 text-center text-[#77718A] text-sm">Loading dashboards...</div>
        ) : charts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#E9E2FF] p-16 text-center shadow-card flex flex-col items-center">
            <div className="h-14 w-14 rounded-2xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-3.5">
              <PieChart className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-[#1E1B2E]">No saved charts on dashboard</h3>
            <p className="text-xs text-[#77718A] mt-1.5 mb-6 max-w-sm">
              Ask business questions in the AI Analytics screen and click &apos;Save Chart&apos; to pin them here.
            </p>
            <Link href="/analytics">
              <PrimaryButton size="sm">Explore Analytics</PrimaryButton>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {charts.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-3xl border border-[#E9E2FF] p-7 shadow-card flex flex-col justify-between hover:shadow-hover transition-all duration-200"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-[#1E1B2E] text-base">{c.title}</h3>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary" size="sm">
                        {c.chart_type}
                      </Badge>
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="p-1.5 text-[#77718A] hover:text-[#E05252] hover:bg-[#F8F6FF] rounded-lg transition-colors"
                        title="Remove Chart"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {c.source_sql && (
                    <p className="text-[11px] font-mono text-[#77718A] truncate mb-5 bg-[#F8F6FF] p-2 rounded-xl border border-[#E9E2FF]">
                      {c.source_sql}
                    </p>
                  )}
                  <div className="w-full h-72">
                    {renderPlotlyData(c) ? (
                      <Plot
                        data={renderPlotlyData(c)}
                        layout={{
                          autosize: true,
                          margin: { l: 45, r: 15, t: 20, b: 45 },
                          paper_bgcolor: "transparent",
                          plot_bgcolor: "transparent",
                          font: { family: "inherit", color: "#77718A" },
                          xaxis: { gridcolor: "#F3EEFF" },
                          yaxis: { gridcolor: "#F3EEFF" },
                        }}
                        useResizeHandler
                        className="w-full h-full"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F8F6FF] rounded-2xl text-[#77718A] text-xs p-6 text-center border border-dashed border-[#E9E2FF]">
                        <PieChart className="h-8 w-8 text-[#8B6CE8]/50 mb-2" />
                        <span className="font-bold text-[#1E1B2E]">No cached records</span>
                        <span className="text-[11px] text-[#77718A] mt-1">
                          Query saved. Re-run query in AI Analytics to refresh cached visualization.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
