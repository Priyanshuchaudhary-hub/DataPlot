"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset, Workspace } from "@/types";
import { Database, Sparkles, LineChart, FileText, ArrowUpRight, Activity } from "lucide-react";
import { formatDate } from "@/lib/utils";

export default function DashboardOverviewPage() {
  const { user, activeWorkspaceId, workspaces } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspaceId) return;

    const loadData = async () => {
      setLoading(true);
      try {
        const [dsList, logs] = await Promise.all([
          apiRequest<Dataset[]>("/datasets").catch(() => []),
          apiRequest<any[]>("/audit").catch(() => []),
        ]);
        setDatasets(dsList || []);
        setAuditLogs(logs || []);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [activeWorkspaceId]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome back, {user?.name || "Analyst"}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Workspace: <span className="font-semibold text-slate-800">{activeWs?.name || "Personal Workspace"}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/datasets"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition shadow-sm flex items-center gap-2"
            >
              <Database className="h-4 w-4" /> Upload Dataset
            </Link>
            <Link
              href="/analytics"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-sm font-medium transition shadow-sm flex items-center gap-2"
            >
              <Sparkles className="h-4 w-4 text-emerald-400" /> Ask AI
            </Link>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Active Datasets</p>
              <p className="text-2xl font-bold text-slate-900">{datasets.length}</p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Total Rows Indexed</p>
              <p className="text-2xl font-bold text-slate-900">
                {datasets.reduce((acc, d) => acc + (d.row_count || 0), 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <LineChart className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Workspace Members</p>
              <p className="text-2xl font-bold text-slate-900">{activeWs?.member_count || 1}</p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Data Retention</p>
              <p className="text-2xl font-bold text-slate-900">{activeWs?.retention_days || 90} Days</p>
            </div>
          </div>
        </div>

        {/* Recent Datasets & Audit Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Datasets */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Recent Datasets</h2>
              <Link href="/datasets" className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                View all <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-8 text-center text-sm text-slate-400">Loading datasets...</div>
            ) : datasets.length === 0 ? (
              <div className="py-10 text-center">
                <Database className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">No datasets uploaded yet</p>
                <p className="text-xs text-slate-400 mt-1 mb-4">Upload a CSV or XLSX file to begin analysis</p>
                <Link
                  href="/datasets"
                  className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-md shadow-sm"
                >
                  Upload First Dataset
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {datasets.slice(0, 5).map((d) => (
                  <Link
                    key={d.id}
                    href={`/datasets/${d.id}`}
                    className="py-3 flex items-center justify-between hover:bg-slate-50 rounded-lg px-2 transition group"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800 group-hover:text-emerald-600 transition">
                        {d.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {d.row_count.toLocaleString()} rows • v{d.current_version} • {formatDate(d.created_at)}
                      </p>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 capitalize">
                      {d.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Audit Logs */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Workspace Audit Trail</h2>
              <span className="text-xs text-slate-400">Real-time security events</span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-sm text-slate-400">Loading audit log...</div>
            ) : auditLogs.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">
                No security audit events recorded.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-slate-800 capitalize">
                        {log.action.replace("_", " ")}
                      </p>
                      <p className="text-xs text-slate-400">
                        {log.resource_type} • {formatDate(log.created_at)}
                      </p>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                      {log.ip_hash ? log.ip_hash.slice(0, 8) : "local"}
                    </span>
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
