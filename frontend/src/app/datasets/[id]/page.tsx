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
} from "lucide-react";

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
        <div className="py-20 text-center text-slate-400 text-sm">Loading dataset details...</div>
      </AppShell>
    );
  }

  const totalPages = Math.ceil(previewData.total_rows / pageSize) || 1;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">{dataset.name}</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                v{selectedVersion}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Source: <span className="font-mono">{dataset.original_filename}</span> • {previewData.total_rows.toLocaleString()} rows • Uploaded {formatDate(dataset.created_at)}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Version Switcher */}
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
              <History className="h-3.5 w-3.5 text-slate-500 ml-1.5" />
              <span className="font-semibold text-slate-600">Version:</span>
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(Number(e.target.value))}
                className="bg-white border border-slate-300 rounded px-2 py-1 font-mono text-xs focus:outline-none"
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

            <button
              onClick={() => router.push("/analytics")}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition shadow-sm flex items-center gap-1.5"
            >
              <Sparkles className="h-4 w-4" /> Ask Questions
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="border-b border-slate-200 flex gap-6 text-sm font-semibold text-slate-500">
          <button
            onClick={() => setActiveTab("preview")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "preview" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <TableIcon className="h-4 w-4" /> Preview Table
          </button>
          <button
            onClick={() => setActiveTab("schema")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "schema" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <Layers className="h-4 w-4" /> Schema & Types
          </button>
          <button
            onClick={() => setActiveTab("quality")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "quality" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <CheckCircle className="h-4 w-4" /> Data Quality
          </button>
          <button
            onClick={() => setActiveTab("cleaning")}
            className={`pb-3 border-b-2 transition flex items-center gap-2 ${
              activeTab === "cleaning" ? "border-emerald-600 text-emerald-600" : "border-transparent hover:text-slate-800"
            }`}
          >
            <Wand2 className="h-4 w-4" /> Clean & Transform
          </button>
        </div>

        {/* Tab 1: Preview Table */}
        {activeTab === "preview" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>Showing rows {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, previewData.total_rows)} of {previewData.total_rows.toLocaleString()}</span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="p-1 border rounded disabled:opacity-30 hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span>Page {page} of {totalPages}</span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                  className="p-1 border rounded disabled:opacity-30 hover:bg-slate-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    {previewData.columns.map((c) => (
                      <th key={c} className="px-4 py-2.5 whitespace-nowrap border-r border-slate-200 last:border-r-0">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50/60 font-mono">
                      {previewData.columns.map((c) => (
                        <td key={c} className="px-4 py-2 whitespace-nowrap border-r border-slate-100 last:border-r-0 text-slate-800">
                          {row[c] !== null && row[c] !== undefined ? String(row[c]) : <span className="text-slate-300 italic">null</span>}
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
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold uppercase border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Column Name</th>
                  <th className="px-6 py-3">Data Type</th>
                  <th className="px-6 py-3">Missing Values</th>
                  <th className="px-6 py-3">Unique Values</th>
                  <th className="px-6 py-3">Sample Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {profile.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-50/50">
                    <td className="px-6 py-3 font-semibold text-slate-800">{col.name}</td>
                    <td className="px-6 py-3 text-slate-600">{col.dtype}</td>
                    <td className="px-6 py-3">
                      <span className={col.missing_count > 0 ? "text-amber-600 font-medium" : "text-slate-400"}>
                        {col.missing_count} ({col.missing_pct}%)
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-600">{col.unique_count.toLocaleString()}</td>
                    <td className="px-6 py-3 text-slate-500 truncate max-w-xs font-sans">
                      {col.sample_values.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Quality */}
        {activeTab === "quality" && profile && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase">Completeness Score</p>
                <p className="text-3xl font-black text-emerald-600 mt-1">{profile.completeness_score}%</p>
                <div className="w-full bg-slate-100 h-2 rounded-full mt-3 overflow-hidden">
                  <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${profile.completeness_score}%` }} />
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase">Duplicate Rows</p>
                <p className={`text-3xl font-black mt-1 ${profile.duplicate_rows > 0 ? "text-amber-600" : "text-slate-800"}`}>
                  {profile.duplicate_rows}
                </p>
                <p className="text-xs text-slate-400 mt-2">Identical rows across all columns</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase">Total Columns</p>
                <p className="text-3xl font-black text-slate-800 mt-1">{profile.column_count}</p>
                <p className="text-xs text-slate-400 mt-2">Normalized snake_case identifiers</p>
              </div>
            </div>

            {/* Recommendations */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">Recommended Cleaning Actions</h3>
              {profile.recommendations.length === 0 ? (
                <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">
                  Dataset is in pristine analytical condition. No immediate transformations required.
                </p>
              ) : (
                <div className="space-y-2">
                  {profile.recommendations.map((rec, i) => (
                    <div key={i} className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/60 border border-amber-200/60 text-xs text-amber-900">
                      <Sparkles className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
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
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
              <h3 className="text-base font-bold text-slate-900 mb-1">Interactive Transformation Workbench</h3>
              <p className="text-xs text-slate-500 mb-6">
                Preview data transformations safely before applying. Applying creates an immutable version (v{selectedVersion + 1}) preserving full provenance.
              </p>

              {cleanError && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{cleanError}</span>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Select Operation
                  </label>
                  <select
                    value={cleanAction}
                    onChange={(e) => setCleanAction(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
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
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Target Column
                    </label>
                    <select
                      value={targetColumn}
                      onChange={(e) => setTargetColumn(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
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
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                        Imputation Strategy
                      </label>
                      <select
                        value={cleanStrategy}
                        onChange={(e) => setCleanStrategy(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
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
                        <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                          Constant Value
                        </label>
                        <input
                          type="text"
                          value={cleanConstant}
                          onChange={(e) => setCleanConstant(e.target.value)}
                          placeholder="e.g. Unknown or 0"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex items-center gap-3">
                  <button
                    onClick={handlePreviewClean}
                    disabled={cleanLoading}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition"
                  >
                    {cleanLoading ? "Previewing..." : "Preview Diff"}
                  </button>
                  {previewDiff && (
                    <button
                      onClick={handleApplyClean}
                      disabled={cleanLoading}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition flex items-center gap-1.5"
                    >
                      Apply & Commit Version (v{selectedVersion + 1}) <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Preview Diff Display */}
            {previewDiff && (
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h4 className="text-sm font-bold text-slate-900 mb-2">Transformation Preview Summary</h4>
                <div className="flex gap-6 text-xs text-slate-600 mb-4 font-mono">
                  <span>Rows Before: <b>{previewDiff.rows_before}</b></span>
                  <span>Rows After: <b>{previewDiff.rows_after}</b></span>
                  <span>Impact: <b>{previewDiff.rows_before - previewDiff.rows_after} rows dropped</b></span>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 text-emerald-800 text-xs mb-4">
                  Changes: {JSON.stringify(previewDiff.changes_summary)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
