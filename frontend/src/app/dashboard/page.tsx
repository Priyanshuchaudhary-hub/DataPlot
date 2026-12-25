"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { Dataset } from "@/types";
import {
  Database,
  Sparkles,
  LineChart,
  ArrowUpRight,
  Activity,
  Layers,
  Clock,
  Shield,
  FileSpreadsheet,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { StatCard, ActivityItem } from "@/components/ui/Cards";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

export default function DashboardOverviewPage() {
  const { user, activeWorkspaceId, workspaces } = useAuth();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState("");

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

  // Format "today" on the client only so the server-rendered markup never
  // disagrees with the browser's timezone/locale during hydration.
  useEffect(() => {
    setCurrentDate(
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(new Date())
    );
  }, []);

  const totalRows = datasets.reduce((acc, d) => acc + (d.row_count || 0), 0);

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Welcome Section */}
        <div className="bg-white rounded-3xl border border-[#E9E2FF] p-7 sm:p-8 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative overflow-hidden">
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F3EEFF] text-[#6438C8] text-xs font-semibold">
              <Calendar className="h-3.5 w-3.5" />
              <span className="min-h-[1rem] inline-block">{currentDate}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] tracking-tight">
              Welcome back, {user?.name?.split(" ")[0] || "Analyst"}
            </h1>
            <p className="text-xs sm:text-sm text-[#77718A] max-w-xl">
              Workspace{" "}
              <span className="font-semibold text-[#1E1B2E]">
                {activeWs?.name || "Personal Workspace"}
              </span>{" "}
              is operating with DuckDB in-memory isolation and deterministic AST safety.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 relative z-10">
            <Link href="/datasets">
              <PrimaryButton icon={<Database className="h-4 w-4" />}>
                Upload Dataset
              </PrimaryButton>
            </Link>
            <Link href="/analytics">
              <SecondaryButton icon={<Sparkles className="h-4 w-4" />}>
                Ask AI Questions
              </SecondaryButton>
            </Link>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard
            title="Active Datasets"
            value={loading ? "..." : datasets.length}
            description="Uploaded and verified"
            icon={<Database className="h-5 w-5" />}
            trend={{ value: "+100%", positive: true }}
            highlight={datasets.length > 0}
          />
          <StatCard
            title="Indexed Records"
            value={loading ? "..." : totalRows.toLocaleString()}
            description="Stored in immutable Parquet"
            icon={<FileSpreadsheet className="h-5 w-5" />}
            trend={{ value: "Safe AST", positive: true }}
          />
          <StatCard
            title="Workspace Members"
            value={activeWs?.member_count || 1}
            description="RBAC Enforced (Owner > Admin > Analyst)"
            icon={<Layers className="h-5 w-5" />}
          />
          <StatCard
            title="Data Retention"
            value={`${activeWs?.retention_days || 90}d`}
            description="Automatic log archival window"
            icon={<Shield className="h-5 w-5" />}
          />
        </div>

        {/* Two-Column Grid: Recent Datasets & Structured Activity Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Recent Datasets */}
          <div className="bg-white rounded-3xl border border-[#E9E2FF] p-6 sm:p-7 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-[#E9E2FF]">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B2E]">Active Datasets</h2>
                  <p className="text-xs text-[#77718A]">Spreadsheets loaded into analytical memory</p>
                </div>
                <Link
                  href="/datasets"
                  className="text-xs font-semibold text-[#7552D8] hover:text-[#5E37BF] flex items-center gap-1 group"
                >
                  View all <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
              </div>

              {loading ? (
                <div className="space-y-3 py-2">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : datasets.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center">
                  <div className="h-12 w-12 rounded-2xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-3">
                    <Database className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-[#1E1B2E]">No datasets uploaded yet</p>
                  <p className="text-xs text-[#77718A] mt-1 mb-5 max-w-xs">
                    Upload a CSV or XLSX spreadsheet to profile, query with AI, and forecast.
                  </p>
                  <Link href="/datasets">
                    <PrimaryButton size="sm">Upload First Dataset</PrimaryButton>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#E9E2FF]/60">
                  {datasets.slice(0, 5).map((d) => (
                    <Link
                      key={d.id}
                      href={`/datasets/${d.id}`}
                      className="py-3.5 flex items-center justify-between hover:bg-[#F8F6FF] rounded-xl px-2.5 transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center shrink-0">
                          <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1E1B2E] truncate group-hover:text-[#8B6CE8] transition-colors">
                            {d.name}
                          </p>
                          <p className="text-xs text-[#77718A] truncate">
                            {d.row_count.toLocaleString()} rows • v{d.current_version} • {formatDate(d.created_at)}
                          </p>
                        </div>
                      </div>
                      <Badge variant="primary" size="sm">
                        {d.status}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Section */}
          <div className="bg-white rounded-3xl border border-[#E9E2FF] p-6 sm:p-7 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-[#E9E2FF]">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B2E]">Audit & Activity Stream</h2>
                  <p className="text-xs text-[#77718A]">Real-time security and query audit trail</p>
                </div>
                <Badge variant="outline" size="sm">
                  Immutable Log
                </Badge>
              </div>

              {loading ? (
                <div className="space-y-3 py-2">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="py-12 text-center text-[#77718A] text-xs">
                  No security audit events recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-[#E9E2FF]/60">
                  {auditLogs.slice(0, 5).map((log) => (
                    <ActivityItem
                      key={log.id}
                      icon={<Activity className="h-4 w-4" />}
                      title={log.action.replace(/_/g, " ")}
                      subtitle={`${log.resource_type || "Resource"} • ${log.ip_hash ? log.ip_hash.slice(0, 8) : "local"}`}
                      timestamp={formatDate(log.created_at)}
                      statusBadge={
                        <Badge variant="success" size="sm">
                          Verified
                        </Badge>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
