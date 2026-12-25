"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import { Plus, Users, Shield, Calendar, Trash2, CheckCircle2 } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { InputField } from "@/components/ui/InputField";

export default function WorkspacesPage() {
  const { workspaces, activeWorkspaceId, setActiveWorkspaceId, refetchWorkspaces } = useAuth();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setError(null);
    setLoading(true);
    try {
      const created = await apiRequest("/workspaces", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() }),
      });
      setName("");
      await refetchWorkspaces();
      if (created?.id) {
        setActiveWorkspaceId(created.id);
      }
    } catch (err: any) {
      setError(err.message || "Failed to create workspace");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (wsId: string, wsName: string) => {
    if (
      !confirm(
        `Are you sure you want to delete "${wsName}"? All datasets, charts, and reports will be permanently deleted.`
      )
    ) {
      return;
    }

    try {
      await apiRequest(`/workspaces/${wsId}`, { method: "DELETE" });
      const remaining = await refetchWorkspaces();
      const list = Array.isArray(remaining) ? remaining : [];
      if (wsId === activeWorkspaceId && list.length > 0) {
        setActiveWorkspaceId(list[0].id);
      }
    } catch (err: any) {
      alert(err.message || "Failed to delete workspace");
    }
  };

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] tracking-tight">
            Workspaces & Multi-Tenant Isolation
          </h1>
          <p className="text-xs sm:text-sm text-[#77718A] mt-1.5 max-w-2xl">
            DataPilot enforces strict multi-tenant boundaries. Each workspace maintains independent datasets,
            versioned Parquet files, analytical query histories, and member access.
          </p>
        </div>

        {/* Create Workspace */}
        <div className="bg-white p-7 rounded-3xl border border-[#E9E2FF] shadow-card max-w-xl">
          <h2 className="text-base font-bold text-[#1E1B2E] mb-3">Create New Workspace</h2>
          {error && (
            <div className="mb-4 p-3 bg-[#E05252]/10 text-[#E05252] text-xs font-semibold rounded-xl">
              {error}
            </div>
          )}
          <form onSubmit={handleCreate} className="flex gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Growth Marketing, Finance Q3"
              className="flex-1 px-4 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs text-[#1E1B2E] placeholder:text-[#77718A]/60 focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20"
            />
            <PrimaryButton
              type="submit"
              loading={loading}
              icon={<Plus className="h-4 w-4" />}
              className="py-2.5 h-10 text-xs font-bold"
            >
              Create
            </PrimaryButton>
          </form>
        </div>

        {/* Workspaces List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            return (
              <div
                key={ws.id}
                className={`bg-white rounded-3xl border p-7 shadow-card transition-all duration-200 flex flex-col justify-between ${
                  isActive
                    ? "border-[#A58AF8] ring-2 ring-[#A58AF8]/30 shadow-hover"
                    : "border-[#E9E2FF] hover:border-[#A58AF8]/50"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <h3 className="font-bold text-[#1E1B2E] text-base">{ws.name}</h3>
                    <Badge variant={isActive ? "primary" : "secondary"} size="sm">
                      {ws.role}
                    </Badge>
                  </div>

                  <div className="space-y-2 text-xs text-[#77718A] mt-5">
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[#8B6CE8]" />
                      <span>{ws.member_count || 1} team member(s)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-[#8B6CE8]" />
                      <span>{ws.retention_days} days retention policy</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-[#8B6CE8]" />
                      <span>Created {formatDate(ws.created_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-4 border-t border-[#E9E2FF] flex items-center justify-between">
                  {isActive ? (
                    <span className="text-xs font-bold text-[#8B6CE8] flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Currently Active
                    </span>
                  ) : (
                    <button
                      onClick={() => setActiveWorkspaceId(ws.id)}
                      className="text-xs font-bold text-[#1E1B2E] hover:text-[#8B6CE8] transition-colors"
                    >
                      Switch to Workspace →
                    </button>
                  )}

                  {ws.role === "owner" && workspaces.length > 1 && (
                    <button
                      onClick={() => handleDelete(ws.id, ws.name)}
                      className="p-1.5 text-[#77718A] hover:text-[#E05252] hover:bg-[#F8F6FF] transition-colors rounded-lg"
                      title="Delete Workspace"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
