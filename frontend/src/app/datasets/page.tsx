"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset } from "@/types";
import { formatDate } from "@/lib/utils";
import { UploadCloud, FileSpreadsheet, Trash2, ArrowRight, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";

export default function DatasetsPage() {
  const { activeWorkspaceId } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDatasets = async () => {
    try {
      setLoading(true);
      const list = await apiRequest<Dataset[]>("/datasets");
      setDatasets(list || []);
    } catch (err: any) {
      setError(err.message || "Failed to load datasets");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeWorkspaceId) {
      fetchDatasets();
    }
  }, [activeWorkspaceId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".csv") && !file.name.endsWith(".xlsx")) {
      setError("Only .csv and .xlsx spreadsheets are permitted.");
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError("File exceeds the 25 MB limit.");
      return;
    }

    setError(null);
    setUploading(true);
    setUploadProgress(20);

    const formData = new FormData();
    formData.append("file", file);

    try {
      setUploadProgress(50);
      await apiRequest("/datasets/upload", {
        method: "POST",
        body: formData,
      });
      setUploadProgress(100);
      setTimeout(() => {
        setUploading(false);
        setUploadProgress(0);
        fetchDatasets();
      }, 500);
    } catch (err: any) {
      setError(err.message || "Upload failed. Please verify file integrity.");
      setUploading(false);
      setUploadProgress(0);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete dataset "${name}" and all associated versions?`)) {
      return;
    }

    try {
      await apiRequest(`/datasets/${id}`, { method: "DELETE" });
      fetchDatasets();
    } catch (err: any) {
      alert(err.message || "Failed to delete dataset");
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Datasets & Ingestion</h1>
            <p className="text-sm text-slate-500 mt-1">
              Upload raw CSV/XLSX files. Ingestion automatically detects delimiters, normalizes headers, and produces versioned immutable Parquet artifacts.
            </p>
          </div>
          <button
            onClick={fetchDatasets}
            className="p-2 border border-slate-200 rounded-lg hover:bg-slate-100 transition text-slate-600 self-start"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Drag and Drop Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white hover:bg-emerald-50/20 rounded-2xl p-8 text-center cursor-pointer transition shadow-sm"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Click to upload or drag and drop spreadsheet
          </p>
          <p className="text-xs text-slate-400 mt-1">
            CSV, XLSX files up to 25 MB • Max 500 columns • Safe delimiter detection
          </p>

          {uploading && (
            <div className="mt-4 max-w-xs mx-auto">
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Uploading and validating...</p>
            </div>
          )}
        </div>

        {/* Dataset Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Workspace Datasets</h2>
            <span className="text-xs text-slate-400">{datasets.length} Total</span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading datasets...</div>
          ) : datasets.length === 0 ? (
            <div className="py-16 text-center">
              <FileSpreadsheet className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No datasets indexed in this workspace</p>
              <p className="text-xs text-slate-400 mt-1">
                Upload your first CSV or Excel file above to begin profiling and querying.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3">Dataset Name</th>
                    <th className="px-6 py-3">Rows</th>
                    <th className="px-6 py-3">Version</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Uploaded</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {datasets.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-6 py-4 font-semibold text-slate-800">
                        <Link
                          href={`/datasets/${d.id}`}
                          className="hover:text-emerald-600 transition flex items-center gap-2"
                        >
                          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                          <span>{d.name}</span>
                        </Link>
                        <p className="text-[11px] text-slate-400 font-normal truncate max-w-xs">
                          {d.original_filename}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-medium">
                        {d.row_count.toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono">
                          v{d.current_version}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 capitalize">
                          <CheckCircle2 className="h-3 w-3" /> {d.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-500 text-xs">
                        {formatDate(d.created_at)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/datasets/${d.id}`}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md transition flex items-center gap-1"
                          >
                            Explore <ArrowRight className="h-3 w-3" />
                          </Link>
                          <button
                            onClick={() => handleDelete(d.id, d.name)}
                            className="p-1.5 text-slate-400 hover:text-red-500 transition rounded"
                            title="Delete Dataset"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
