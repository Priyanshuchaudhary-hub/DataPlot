"use client";

import React, { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset, Report, QueryHistoryItem } from "@/types";
import { formatDate } from "@/lib/utils";
import { FileText, Download, Play, CheckCircle2, History } from "lucide-react";

export default function ReportsPage() {
  const { activeWorkspaceId } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [reports, setReports] = useState<Report[]>([]);
  const [queries, setQueries] = useState<QueryHistoryItem[]>([]);
  const [title, setTitle] = useState("Executive Business Intelligence Summary");
  const [loading, setLoading] = useState(false);
  const [selectedQueries, setSelectedQueries] = useState<string[]>([]);

  const fetchReports = async () => {
    try {
      const list = await apiRequest<Report[]>("/reports");
      setReports(list || []);
    } catch {
      setReports([]);
    }
  };

  useEffect(() => {
    if (!activeWorkspaceId) return;

    const loadData = async () => {
      try {
        const [dsList] = await Promise.all([
          apiRequest<Dataset[]>("/datasets"),
          fetchReports(),
        ]);
        setDatasets(dsList || []);
        if (dsList && dsList.length > 0) {
          setSelectedDatasetId(dsList[0].id);
        }
      } catch {
        setDatasets([]);
      }
    };

    loadData();
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!selectedDatasetId) return;
    apiRequest<QueryHistoryItem[]>(`/analytics/history?dataset_id=${selectedDatasetId}`)
      .then((hist) => setQueries(hist || []))
      .catch(() => setQueries([]));
  }, [selectedDatasetId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDatasetId || !title.trim()) return;

    setLoading(true);
    try {
      await apiRequest("/reports/generate", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDatasetId,
          title: title.trim(),
          include_summary: true,
          include_quality: true,
          query_history_ids: selectedQueries,
        }),
      });
      await fetchReports();
    } catch (err: any) {
      alert(err.message || "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-6 w-6 text-emerald-600" /> Executive Report Builder
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Generate pixel-perfect, publication-ready PDF reports with data lineage, quality scores, and verified queries.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Builder Form */}
          <div className="lg:col-span-1 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Report Options</h3>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Report Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Dataset
                </label>
                <select
                  value={selectedDatasetId}
                  onChange={(e) => setSelectedDatasetId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {queries.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Include Query Insights
                  </label>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto border p-2 rounded-lg text-xs">
                    {queries.slice(0, 5).map((q) => (
                      <label key={q.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedQueries.includes(q.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedQueries([...selectedQueries, q.id]);
                            else setSelectedQueries(selectedQueries.filter((x) => x !== q.id));
                          }}
                        />
                        <span className="truncate">{q.question}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !selectedDatasetId}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {loading ? "Compiling PDF..." : "Generate PDF Report"}
              </button>
            </form>
          </div>

          {/* Historical Reports Archive */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" /> Generated Executive Reports
              </h3>
            </div>

            {reports.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No reports compiled yet. Fill out the configuration and click &apos;Generate PDF Report&apos;.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <div key={r.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{r.title}</p>
                      <p className="text-xs text-slate-400">
                        Generated {formatDate(r.created_at)} • Valid for 7 days
                      </p>
                    </div>

                    <a
                      href={`http://localhost:8000/api/v1/reports/${r.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold rounded text-xs transition flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> Download PDF
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
