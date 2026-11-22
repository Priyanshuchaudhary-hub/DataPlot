"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import { Plus, Users, Shield, Calendar, Trash2 } from "lucide-react";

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
    if (!confirm(`Are you sure you want to delete "${wsName}"? All datasets, charts, and reports will be permanently deleted.`)) {
      return;
    }

    try {
      await apiRequest(`/workspaces/${wsId}`, { method: "DELETE" });
      await refetchWorkspaces();
    } catch (err: any) {
      alert(err.message || "Failed to delete workspace");
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Workspaces & Isolation</h1>
          <p className="text-sm text-slate-500 mt-1">
            DataPilot enforces strict multi-tenant boundaries. Each workspace maintains independent datasets, queries, and team members.
          </p>
        </div>

        {/* Create Workspace */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm max-w-xl">
          <h2 className="text-base font-bold text-slate-900 mb-3">Create New Workspace</h2>
          {error && <div className="mb-3 p-2 bg-red-50 text-red-700 text-xs rounded">{error}</div>}
          <form onSubmit={handleCreate} className="flex gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Growth Marketing, Finance Q3"
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-lg transition shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {loading ? "Creating..." : "Create"}
            </button>
          </form>
        </div>

        {/* Workspaces List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            return (
              <div
                key={ws.id}
                className={`bg-white rounded-xl border p-5 shadow-sm transition flex flex-col justify-between ${
                  isActive ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="font-bold text-slate-900 text-base">{ws.name}</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded font-semibold uppercase bg-slate-100 text-slate-700">
                      {ws.role}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-500 mt-4">
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>{ws.member_count || 1} team member(s)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-slate-400" />
                      <span>{ws.retention_days} days retention policy</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>Created {formatDate(ws.created_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                  {isActive ? (
                    <span className="text-xs font-bold text-emerald-600">Currently Active</span>
                  ) : (
                    <button
                      onClick={() => setActiveWorkspaceId(ws.id)}
                      className="text-xs font-semibold text-slate-700 hover:text-emerald-600 transition"
                    >
                      Switch to Workspace →
                    </button>
                  )}

                  {ws.role === "owner" && workspaces.length > 1 && (
                    <button
                      onClick={() => handleDelete(ws.id, ws.name)}
                      className="p-1.5 text-slate-400 hover:text-red-500 transition rounded"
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
