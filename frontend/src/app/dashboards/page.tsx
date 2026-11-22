"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { SavedChart } from "@/types";
import { PieChart, Trash2, Plus, Code2 } from "lucide-react";

const Plot = dynamic<any>(() => import("react-plotly.js"), { ssr: false, loading: () => <div className="h-48 flex items-center justify-center text-xs text-slate-400">Loading chart...</div> });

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

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="h-6 w-6 text-emerald-600" /> Interactive Dashboards
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Visual KPIs and charts curated from AI queries and conversational analysis.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-400 text-sm">Loading dashboards...</div>
        ) : charts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
            <PieChart className="h-12 w-12 text-slate-300 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-800">No saved charts on dashboard</h3>
            <p className="text-xs text-slate-400 mt-1 mb-4">
              Ask questions in the AI Analytics screen and click &apos;Save Chart&apos; to pin them here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {charts.map((c) => (
              <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-bold text-slate-900 text-sm">{c.title}</h3>
                    <button
                      onClick={() => handleDelete(c.id)}
                      className="p-1 text-slate-400 hover:text-red-500 transition"
                      title="Remove Chart"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {c.source_sql && (
                    <p className="text-[10px] font-mono text-slate-400 truncate mb-4 bg-slate-50 p-1.5 rounded">
                      {c.source_sql}
                    </p>
                  )}
                  <div className="w-full h-64">
                    <Plot
                      data={[
                        {
                          x: [1, 2, 3, 4],
                          y: [10, 15, 13, 17],
                          type: c.chart_type === "line" ? "scatter" : (c.chart_type as any),
                          marker: { color: "#10b981" },
                        },
                      ]}
                      layout={{
                        autosize: true,
                        margin: { l: 40, r: 15, t: 20, b: 40 },
                        paper_bgcolor: "transparent",
                        plot_bgcolor: "transparent",
                      }}
                      useResizeHandler
                      className="w-full h-full"
                    />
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
