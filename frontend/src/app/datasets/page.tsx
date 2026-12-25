"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  UploadCloud,
  FileSpreadsheet,
  Trash2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Plus,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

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
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] tracking-tight">
              Data Ingestion & Explorer
            </h1>
            <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-2xl">
              Upload raw CSV/XLSX files. Ingestion automatically detects delimiters, normalizes headers,
              profiles distributions, and produces immutable Parquet versions for DuckDB.
            </p>
          </div>
          <button
            onClick={fetchDatasets}
            className="p-2.5 border border-[#E9E2FF] rounded-xl hover:bg-[#F8F6FF] transition-colors text-[#77718A] hover:text-[#1E1B2E] self-start"
            title="Refresh Datasets"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#E05252]/10 border border-[#E05252]/20 text-xs font-semibold text-[#E05252] flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Drag and Drop Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-[#E9E2FF] hover:border-[#A58AF8] bg-white hover:bg-[#F8F6FF]/60 rounded-3xl p-10 text-center cursor-pointer transition-all duration-200 shadow-subtle group"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="h-14 w-14 rounded-2xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mx-auto mb-4 group-hover:scale-105 transition-transform shadow-xs">
            <UploadCloud className="h-7 w-7" />
          </div>
          <p className="text-sm sm:text-base font-bold text-[#1E1B2E]">
            Click to upload or drag and drop spreadsheet
          </p>
          <p className="text-xs text-[#77718A] mt-1.5">
            CSV, XLSX files up to 25 MB • Max 500 columns • Safe delimiter detection
          </p>

          {uploading && (
            <div className="mt-5 max-w-xs mx-auto space-y-1.5">
              <div className="w-full bg-[#F3EEFF] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-primary h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] font-semibold text-[#8B6CE8]">
                Uploading and validating spreadsheet... {uploadProgress}%
              </p>
            </div>
          )}
        </div>

        {/* Dataset Table */}
        <div className="bg-white rounded-3xl border border-[#E9E2FF] shadow-card overflow-hidden">
          <div className="px-7 py-5 border-b border-[#E9E2FF] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-[#1E1B2E]">Workspace Datasets</h2>
              <span className="text-xs px-2 py-0.5 rounded-md bg-[#F3EEFF] text-[#8B6CE8] font-semibold">
                {datasets.length} Total
              </span>
            </div>
          </div>

          {loading ? (
            <div className="p-8 space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : datasets.length === 0 ? (
            <div className="py-20 text-center flex flex-col items-center">
              <div className="h-14 w-14 rounded-2xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-3">
                <FileSpreadsheet className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-[#1E1B2E]">No datasets indexed yet</p>
              <p className="text-xs text-[#77718A] mt-1 max-w-sm">
                Upload a CSV or Excel file above to begin profiling, deterministic cleaning, and safe NL2SQL.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FF] text-[#77718A] text-xs uppercase font-semibold border-b border-[#E9E2FF]">
                  <tr>
                    <th className="px-7 py-4">Dataset Name</th>
                    <th className="px-7 py-4">Total Records</th>
                    <th className="px-7 py-4">Active Version</th>
                    <th className="px-7 py-4">Engine Status</th>
                    <th className="px-7 py-4">Ingested At</th>
                    <th className="px-7 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E2FF]/60">
                  {datasets.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F8F6FF]/80 transition-colors group">
                      <td className="px-7 py-4 font-semibold text-[#1E1B2E]">
                        <Link
                          href={`/datasets/${d.id}`}
                          className="hover:text-[#8B6CE8] transition-colors flex items-center gap-2.5"
                        >
                          <FileSpreadsheet className="h-4 w-4 text-[#8B6CE8]" />
                          <span>{d.name}</span>
                        </Link>
                        <p className="text-[11px] text-[#77718A] font-normal truncate max-w-xs mt-0.5">
                          {d.original_filename}
                        </p>
                      </td>
                      <td className="px-7 py-4 text-[#1E1B2E] font-medium">
                        {d.row_count.toLocaleString()}
                      </td>
                      <td className="px-7 py-4">
                        <span className="text-xs px-2.5 py-1 rounded-md bg-[#F8F6FF] text-[#1E1B2E] font-mono border border-[#E9E2FF]">
                          v{d.current_version}
                        </span>
                      </td>
                      <td className="px-7 py-4">
                        <Badge variant="primary" size="sm">
                          {d.status}
                        </Badge>
                      </td>
                      <td className="px-7 py-4 text-[#77718A] text-xs">
                        {formatDate(d.created_at)}
                      </td>
                      <td className="px-7 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link href={`/datasets/${d.id}`}>
                            <SecondaryButton size="sm">
                              Explore <ArrowRight className="h-3 w-3" />
                            </SecondaryButton>
                          </Link>
                          <button
                            onClick={() => handleDelete(d.id, d.name)}
                            className="p-1.5 text-[#77718A] hover:text-[#E05252] transition-colors rounded-lg hover:bg-[#F8F6FF]"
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
