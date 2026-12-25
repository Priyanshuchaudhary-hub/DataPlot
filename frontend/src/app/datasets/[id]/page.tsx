"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiRequest } from "@/services/api";
import { Dataset, DatasetProfile, DatasetVersion } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  FileSpreadsheet,
  Table as TableIcon,
  CheckCircle,
  Sparkles,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Layers,
  ArrowRight,
  AlertCircle,
  History,
  TrendingUp,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

export default function DataExplorerPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<"preview" | "schema" | "quality" | "cleaning">("preview");

  // Preview tab state
  const [previewData, setPreviewData] = useState<{ columns: string[]; rows: any[]; total_rows: number }>({
    columns: [],
    rows: [],
    total_rows: 0,
  });
  const [page, setPage] = useState(1);
  const pageSize = 20;

  // Profile tab state
  const [profile, setProfile] = useState<DatasetProfile | null>(null);

  // Cleaning tab state
  const [cleanAction, setCleanAction] = useState("remove_duplicates");
  const [targetColumn, setTargetColumn] = useState("");
  const [cleanStrategy, setCleanStrategy] = useState("median");
  const [cleanConstant, setCleanConstant] = useState("");
  const [previewDiff, setPreviewDiff] = useState<any | null>(null);
  const [cleanLoading, setCleanLoading] = useState(false);
  const [cleanError, setCleanError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const loadDatasetDetails = async () => {
    try {
      setLoading(true);
      const [d, vList] = await Promise.all([
        apiRequest<Dataset>(`/datasets/${id}`),
        apiRequest<DatasetVersion[]>(`/datasets/${id}/versions`),
      ]);
      setDataset(d);
      setVersions(vList || []);
      if (vList && vList.length > 0) {
        setSelectedVersion(vList[0].version_number ?? vList[0].version ?? 1);
      }
    } catch {
      router.push("/datasets");
    } finally {
      setLoading(false);
    }
  };

  const loadVersionData = async (vNum: number) => {
    try {
      const [prev, prof] = await Promise.all([
        apiRequest<{ columns: string[]; rows: any[]; total_rows: number }>(
          `/datasets/${id}/preview?version=${vNum}&page=${page}&page_size=${pageSize}`
        ),
        apiRequest<DatasetProfile>(`/datasets/${id}/profile?version=${vNum}`),
      ]);
      setPreviewData(prev);
      setProfile(prof);
      if (prev.columns.length > 0 && !targetColumn) {
        setTargetColumn(prev.columns[0]);
      }
    } catch {
      // Version load error handled gracefully
    }
  };

  useEffect(() => {
    if (id) loadDatasetDetails();
  }, [id]);

  useEffect(() => {
    if (id && selectedVersion) loadVersionData(selectedVersion);
  }, [id, selectedVersion, page]);

  const handlePreviewClean = async () => {
    setCleanError(null);
    setCleanLoading(true);
    try {
      const op: any = { action: cleanAction, column: targetColumn };
      if (cleanAction === "fill_nulls") {
        op.params = { strategy: cleanStrategy, value: cleanConstant };
      }
      const res = await apiRequest(`/datasets/${id}/clean`, {
        method: "POST",
        body: JSON.stringify({ mode: "preview", operations: [op] }),
      });
      setPreviewDiff(res);
    } catch (err: any) {
      setCleanError(err.message || "Preview failed");
    } finally {
      setCleanLoading(false);
    }
  };

  const handleApplyClean = async () => {
    if (!confirm("This will commit an immutable new version. Proceed?")) return;
    setCleanError(null);
    setCleanLoading(true);
    try {
      const op: any = { action: cleanAction, column: targetColumn };
      if (cleanAction === "fill_nulls") {
        op.params = { strategy: cleanStrategy, value: cleanConstant };
      }
      const newV = await apiRequest(`/datasets/${id}/clean`, {
        method: "POST",
        body: JSON.stringify({ mode: "apply", operations: [op] }),
      });
      setPreviewDiff(null);
      await loadDatasetDetails();
      if (newV?.version) {
        setSelectedVersion(newV.version);
        setActiveTab("preview");
      }
    } catch (err: any) {
      setCleanError(err.message || "Cleaning apply failed");
    } finally {
      setCleanLoading(false);
    }
  };

  if (loading || !dataset) {
    return (
      <AppShell>
        <div className="py-20 text-center text-[#77718A] text-sm flex flex-col items-center">
          <Skeleton className="h-10 w-48 mb-3" />
          <span>Loading dataset provenance & profile...</span>
        </div>
      </AppShell>
    );
  }

  const totalPages = Math.ceil(previewData.total_rows / pageSize) || 1;

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Top Header Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] tracking-tight">
                {dataset.name}
              </h1>
              <span className="text-xs px-2.5 py-1 rounded-md font-bold bg-[#F3EEFF] text-[#8B6CE8] border border-[#E9E2FF]">
                v{selectedVersion}
              </span>
            </div>
            <p className="text-xs text-[#77718A]">
              Source: <span className="font-mono text-[#1E1B2E]">{dataset.original_filename}</span> •{" "}
              {previewData.total_rows.toLocaleString()} rows • Uploaded {formatDate(dataset.created_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Version Switcher */}
            <div className="flex items-center gap-2 bg-[#F8F6FF] px-3 py-1.5 rounded-xl border border-[#E9E2FF] text-xs">
              <History className="h-3.5 w-3.5 text-[#8B6CE8]" />
              <span className="font-semibold text-[#77718A]">Version:</span>
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(Number(e.target.value))}
                className="bg-white border border-[#E9E2FF] rounded-lg px-2.5 py-1 font-mono text-xs font-semibold text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
              >
                {versions.map((v) => {
                  const vNum = v.version_number ?? v.version ?? 1;
                  return (
                    <option key={v.id} value={vNum}>
                      v{vNum} ({v.row_count.toLocaleString()} rows)
                    </option>
                  );
                })}
              </select>
            </div>

            <PrimaryButton
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => router.push("/analytics")}
            >
              Ask AI Questions
            </PrimaryButton>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="border-b border-[#E9E2FF] flex gap-6 text-sm font-semibold text-[#77718A]">
          <button
            onClick={() => setActiveTab("preview")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "preview"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <TableIcon className="h-4 w-4" /> Preview Table
          </button>
          <button
            onClick={() => setActiveTab("schema")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "schema"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <Layers className="h-4 w-4" /> Schema & Types
          </button>
          <button
            onClick={() => setActiveTab("quality")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "quality"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <CheckCircle className="h-4 w-4" /> Data Quality Profile
          </button>
          <button
            onClick={() => setActiveTab("cleaning")}
            className={`pb-3.5 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "cleaning"
                ? "border-[#8B6CE8] text-[#8B6CE8] font-bold"
                : "border-transparent hover:text-[#1E1B2E]"
            }`}
          >
            <Wand2 className="h-4 w-4" /> Clean & Transform
          </button>
        </div>

        {/* Tab 1: Preview Table */}
        {activeTab === "preview" && (
          <div className="bg-white rounded-3xl border border-[#E9E2FF] shadow-card overflow-hidden">
            <div className="p-4 px-6 border-b border-[#E9E2FF] flex items-center justify-between text-xs text-[#77718A] bg-[#F8F6FF]">
              <span>
                Showing rows {(page - 1) * pageSize + 1} to{" "}
                {Math.min(page * pageSize, previewData.total_rows)} of{" "}
                {previewData.total_rows.toLocaleString()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="p-1.5 border border-[#E9E2FF] rounded-lg disabled:opacity-30 bg-white hover:bg-[#F3EEFF] transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-semibold text-[#1E1B2E]">
                  Page {page} of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                  className="p-1.5 border border-[#E9E2FF] rounded-lg disabled:opacity-30 bg-white hover:bg-[#F3EEFF] transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F8F6FF] sticky top-0 border-b border-[#E9E2FF] text-[#77718A] font-semibold uppercase">
                  <tr>
                    {previewData.columns.map((c) => (
                      <th
                        key={c}
                        className="px-5 py-3 whitespace-nowrap border-r border-[#E9E2FF] last:border-r-0"
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E2FF]/60 font-mono">
                  {previewData.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-[#F8F6FF]/70 transition-colors">
                      {previewData.columns.map((c) => (
                        <td
                          key={c}
                          className="px-5 py-2.5 whitespace-nowrap border-r border-[#E9E2FF]/60 last:border-r-0 text-[#1E1B2E]"
                        >
                          {row[c] !== null && row[c] !== undefined ? (
                            String(row[c])
                          ) : (
                            <span className="text-[#77718A]/40 italic">null</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Schema */}
        {activeTab === "schema" && profile && (
          <div className="bg-white rounded-3xl border border-[#E9E2FF] shadow-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F6FF] text-[#77718A] font-semibold uppercase border-b border-[#E9E2FF]">
                <tr>
                  <th className="px-7 py-3.5">Column Name</th>
                  <th className="px-7 py-3.5">Inferred Dtype</th>
                  <th className="px-7 py-3.5">Missing Values</th>
                  <th className="px-7 py-3.5">Unique Count</th>
                  <th className="px-7 py-3.5">Sample Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2FF]/60 font-mono">
                {profile.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-[#F8F6FF]/60 transition-colors">
                    <td className="px-7 py-3.5 font-bold text-[#1E1B2E]">{col.name}</td>
                    <td className="px-7 py-3.5 text-[#8B6CE8] font-semibold">{col.dtype}</td>
                    <td className="px-7 py-3.5">
                      <span
                        className={
                          col.missing_count > 0 ? "text-[#E9A23B] font-semibold" : "text-[#77718A]"
                        }
                      >
                        {col.missing_count} ({col.missing_pct}%)
                      </span>
                    </td>
                    <td className="px-7 py-3.5 text-[#1E1B2E]">
                      {col.unique_count.toLocaleString()}
                    </td>
                    <td className="px-7 py-3.5 text-[#77718A] truncate max-w-xs font-sans">
                      {col.sample_values.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Quality Profile */}
        {activeTab === "quality" && profile && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl border border-[#E9E2FF] shadow-card">
                <p className="text-xs font-semibold text-[#77718A] uppercase tracking-wider">
                  Completeness Score
                </p>
                <p className="text-3xl font-black text-[#8B6CE8] mt-1.5">
                  {profile.completeness_score}%
                </p>
                <div className="w-full bg-[#F3EEFF] h-2.5 rounded-full mt-3 overflow-hidden">
                  <div
                    className="bg-gradient-primary h-2.5 rounded-full"
                    style={{ width: `${profile.completeness_score}%` }}
                  />
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-[#E9E2FF] shadow-card">
                <p className="text-xs font-semibold text-[#77718A] uppercase tracking-wider">
                  Duplicate Rows
                </p>
                <p
                  className={`text-3xl font-black mt-1.5 ${
                    profile.duplicate_rows > 0 ? "text-[#E9A23B]" : "text-[#1E1B2E]"
                  }`}
                >
                  {profile.duplicate_rows}
                </p>
                <p className="text-xs text-[#77718A] mt-2">Identical records across columns</p>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-[#E9E2FF] shadow-card">
                <p className="text-xs font-semibold text-[#77718A] uppercase tracking-wider">
                  Total Columns
                </p>
                <p className="text-3xl font-black text-[#1E1B2E] mt-1.5">{profile.column_count}</p>
                <p className="text-xs text-[#77718A] mt-2">Normalized snake_case identifiers</p>
              </div>
            </div>

            {/* Recommendations */}
            <div className="bg-white p-7 rounded-3xl border border-[#E9E2FF] shadow-card">
              <h3 className="text-base font-bold text-[#1E1B2E] mb-4">
                Recommended Cleaning Transformations
              </h3>
              {profile.recommendations.length === 0 ? (
                <div className="text-xs text-[#16A36A] bg-[#16A36A]/10 border border-[#16A36A]/20 p-4 rounded-2xl font-semibold">
                  Dataset is in pristine analytical condition. No immediate transformations required.
                </div>
              ) : (
                <div className="space-y-3">
                  {profile.recommendations.map((rec, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF] text-xs font-medium text-[#1E1B2E]"
                    >
                      <Sparkles className="h-4 w-4 text-[#8B6CE8] shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Cleaning Workbench */}
        {activeTab === "cleaning" && (
          <div className="space-y-8">
            <div className="bg-white p-8 rounded-3xl border border-[#E9E2FF] shadow-card max-w-2xl">
              <h3 className="text-base font-bold text-[#1E1B2E] mb-1">
                Deterministic Transformation Workbench
              </h3>
              <p className="text-xs text-[#77718A] mb-6">
                Preview data transformations safely before applying. Applying produces an immutable version
                (v{selectedVersion + 1}) stored as Parquet artifact.
              </p>

              {cleanError && (
                <div className="mb-4 p-3.5 bg-[#E05252]/10 text-[#E05252] text-xs font-semibold rounded-2xl flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{cleanError}</span>
                </div>
              )}

              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                    Select Operation
                  </label>
                  <select
                    value={cleanAction}
                    onChange={(e) => setCleanAction(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20"
                  >
                    <option value="remove_duplicates">Remove Duplicate Rows</option>
                    <option value="trim_whitespace">Trim Whitespace (Text Columns)</option>
                    <option value="fill_nulls">Impute / Fill Null Values</option>
                    <option value="drop_nulls">Drop Rows with Missing Values</option>
                    <option value="cap_outliers">Cap Outliers to IQR Bounds</option>
                  </select>
                </div>

                {["fill_nulls", "cap_outliers", "trim_whitespace"].includes(cleanAction) && (
                  <div>
                    <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                      Target Column
                    </label>
                    <select
                      value={targetColumn}
                      onChange={(e) => setTargetColumn(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20"
                    >
                      {previewData.columns.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {cleanAction === "fill_nulls" && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                        Imputation Strategy
                      </label>
                      <select
                        value={cleanStrategy}
                        onChange={(e) => setCleanStrategy(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                      >
                        <option value="median">Median (Numeric)</option>
                        <option value="mean">Mean (Numeric)</option>
                        <option value="mode">Mode (Most Frequent)</option>
                        <option value="ffill">Forward Fill</option>
                        <option value="constant">Custom Constant</option>
                      </select>
                    </div>
                    {cleanStrategy === "constant" && (
                      <div>
                        <label className="block text-xs font-semibold text-[#77718A] uppercase mb-1.5">
                          Constant Value
                        </label>
                        <input
                          type="text"
                          value={cleanConstant}
                          onChange={(e) => setCleanConstant(e.target.value)}
                          placeholder="e.g. Unknown or 0"
                          className="w-full px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex items-center gap-3">
                  <SecondaryButton onClick={handlePreviewClean} loading={cleanLoading}>
                    Preview Diff
                  </SecondaryButton>
                  {previewDiff && (
                    <PrimaryButton
                      onClick={handleApplyClean}
                      loading={cleanLoading}
                      icon={<ArrowRight className="h-4 w-4" />}
                    >
                      Commit Version (v{selectedVersion + 1})
                    </PrimaryButton>
                  )}
                </div>
              </div>
            </div>

            {/* Preview Diff Display */}
            {previewDiff && (
              <div className="bg-white p-7 rounded-3xl border border-[#E9E2FF] shadow-card max-w-2xl">
                <h4 className="text-sm font-bold text-[#1E1B2E] mb-3">
                  Transformation Preview Summary
                </h4>
                <div className="flex gap-6 text-xs text-[#77718A] mb-4 font-mono">
                  <span>
                    Rows Before: <b className="text-[#1E1B2E]">{previewDiff.rows_before}</b>
                  </span>
                  <span>
                    Rows After: <b className="text-[#1E1B2E]">{previewDiff.rows_after}</b>
                  </span>
                  <span>
                    Dropped:{" "}
                    <b className="text-[#8B6CE8]">
                      {previewDiff.rows_before - previewDiff.rows_after}
                    </b>
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF] text-[#1E1B2E] text-xs font-mono">
                  {JSON.stringify(previewDiff.changes_summary)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
