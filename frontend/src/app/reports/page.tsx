"use client";

import React, { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, API_BASE_URL } from "@/services/api";
import { Dataset, Report, QueryHistoryItem } from "@/types";
import { formatDate } from "@/lib/utils";
import { FileText, Download, Play, CheckCircle2, History } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { InputField } from "@/components/ui/InputField";
import { Badge } from "@/components/ui/Badge";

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
      <div className="space-y-8">
        {/* Header */}
        <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] flex items-center gap-2.5 tracking-tight">
              <FileText className="h-6 w-6 text-[#8B6CE8]" /> Executive Report Generator
            </h1>
            <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-xl">
              Compile publication-ready PDF summaries with automated data lineage, quality metrics, and verified SQL queries.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Builder Form */}
          <div className="lg:col-span-1 bg-white p-7 rounded-3xl border border-[#E9E2FF] shadow-card h-fit">
            <h3 className="text-base font-bold text-[#1E1B2E] mb-5">Report Configuration</h3>
            <form onSubmit={handleGenerate} className="space-y-5">
              <InputField
                label="Report Title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77718A] mb-1.5">
                  Source Dataset
                </label>
                <select
                  value={selectedDatasetId}
                  onChange={(e) => setSelectedDatasetId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20"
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
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77718A] mb-1.5">
                    Include Query Insights
                  </label>
                  <div className="space-y-2 max-h-48 overflow-y-auto border border-[#E9E2FF] p-3 rounded-2xl text-xs bg-[#F8F6FF]">
                    {queries.slice(0, 5).map((q) => (
                      <label
                        key={q.id}
                        className="flex items-center gap-2.5 cursor-pointer p-1.5 hover:bg-white rounded-lg transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedQueries.includes(q.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedQueries([...selectedQueries, q.id]);
                            else setSelectedQueries(selectedQueries.filter((x) => x !== q.id));
                          }}
                          className="accent-[#8B6CE8]"
                        />
                        <span className="truncate text-[#1E1B2E] font-medium">{q.question}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <PrimaryButton
                type="submit"
                loading={loading}
                disabled={!selectedDatasetId}
                icon={<Play className="h-4 w-4" />}
                className="w-full py-3 h-11 text-xs font-bold"
              >
                Compile PDF Report
              </PrimaryButton>
            </form>
          </div>

          {/* Historical Reports Archive */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-[#E9E2FF] shadow-card overflow-hidden">
            <div className="px-7 py-5 border-b border-[#E9E2FF]">
              <h3 className="text-base font-bold text-[#1E1B2E] flex items-center gap-2">
                <History className="h-4 w-4 text-[#8B6CE8]" /> Generated Executive Reports
              </h3>
            </div>

            {reports.length === 0 ? (
              <div className="py-20 text-center text-xs text-[#77718A]">
                No reports compiled yet. Fill out the configuration and click &apos;Compile PDF Report&apos;.
              </div>
            ) : (
              <div className="divide-y divide-[#E9E2FF]/60">
                {reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-6 flex items-center justify-between hover:bg-[#F8F6FF]/70 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#1E1B2E]">{r.title}</p>
                      <p className="text-xs text-[#77718A] mt-1">
                        Generated {formatDate(r.created_at)} • Valid for 7 days
                      </p>
                    </div>

                    <a
                      href={`${API_BASE_URL}/reports/${r.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <SecondaryButton size="sm" icon={<Download className="h-3.5 w-3.5" />}>
                        Download PDF
                      </SecondaryButton>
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
