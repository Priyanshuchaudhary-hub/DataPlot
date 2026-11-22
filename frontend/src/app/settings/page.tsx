"use client";

import React, { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { WorkspaceMember } from "@/types";
import { Settings, Users, Shield, UserPlus, Trash2 } from "lucide-react";

export default function SettingsPage() {
  const { user, activeWorkspaceId, workspaces, role, refetchWorkspaces } = useAuth();
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState("analyst");
  const [loading, setLoading] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);

  const fetchMembers = async () => {
    if (!activeWorkspaceId) return;
    try {
      const list = await apiRequest<WorkspaceMember[]>(`/workspaces/${activeWorkspaceId}/members`);
      setMembers(list || []);
    } catch {
      setMembers([]);
    }
  };

  useEffect(() => {
    if (activeWorkspaceId) {
      fetchMembers();
      if (activeWs) {
        setRetentionDays(activeWs.retention_days || 90);
      }
    }
  }, [activeWorkspaceId]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !activeWorkspaceId) return;

    setLoading(true);
    try {
      await apiRequest(`/workspaces/${activeWorkspaceId}/members`, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), role: newRole }),
      });
      setEmail("");
      fetchMembers();
    } catch (err: any) {
      alert(err.message || "Failed to add member");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRole = async (userId: string, roleVal: string) => {
    try {
      await apiRequest(`/workspaces/${activeWorkspaceId}/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role: roleVal }),
      });
      fetchMembers();
    } catch (err: any) {
      alert(err.message || "Failed to change role");
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!confirm("Remove this member from the workspace?")) return;
    try {
      await apiRequest(`/workspaces/${activeWorkspaceId}/members/${userId}`, {
        method: "DELETE",
      });
      fetchMembers();
    } catch (err: any) {
      alert(err.message || "Failed to remove member");
    }
  };

  const handleUpdateRetention = async () => {
    if (!activeWorkspaceId) return;
    try {
      await apiRequest(`/workspaces/${activeWorkspaceId}`, {
        method: "PATCH",
        body: JSON.stringify({ retention_days: Number(retentionDays) }),
      });
      await refetchWorkspaces();
      alert("Retention policy updated successfully");
    } catch (err: any) {
      alert(err.message || "Failed to update retention policy");
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-4xl">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-emerald-600" /> Workspace Settings & Access Control
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage multi-tenant role permissions (Owner &gt; Admin &gt; Analyst &gt; Viewer) and data retention policies.
          </p>
        </div>

        {/* Team Members */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-600" /> Team Members & RBAC
          </h2>

          {/* Add Member Form (Admin/Owner only) */}
          {(role === "owner" || role === "admin") && (
            <form onSubmit={handleAddMember} className="flex gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
              >
                <option value="analyst">Analyst (Upload, Clean, Query)</option>
                <option value="admin">Admin (Manage Members & Settings)</option>
                <option value="viewer">Viewer (Read-Only)</option>
              </select>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition shadow-sm flex items-center gap-1.5"
              >
                <UserPlus className="h-3.5 w-3.5" /> Add Member
              </button>
            </form>
          )}

          {/* Members Table */}
          <table className="w-full text-left text-xs mt-4">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-800">{m.name}</td>
                  <td className="px-4 py-3 text-slate-500 font-mono">{m.email}</td>
                  <td className="px-4 py-3">
                    {role === "owner" && m.role !== "owner" ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleUpdateRole(m.user_id, e.target.value)}
                        className="px-2 py-1 border rounded text-xs capitalize"
                      >
                        <option value="admin">Admin</option>
                        <option value="analyst">Analyst</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    ) : (
                      <span className="capitalize px-2 py-0.5 rounded font-semibold bg-slate-100 text-slate-700">
                        {m.role}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {role === "owner" && m.role !== "owner" && (
                      <button
                        onClick={() => handleRemoveMember(m.user_id)}
                        className="p-1 text-slate-400 hover:text-red-500 transition"
                        title="Remove Member"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Data Retention */}
        {(role === "owner" || role === "admin") && (
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" /> Data Retention Policy
            </h2>
            <p className="text-xs text-slate-500">
              Configure automatic archival and deletion of query logs and reports older than the specified retention window.
            </p>
            <div className="flex items-center gap-3 max-w-sm">
              <input
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs w-32"
              />
              <span className="text-xs text-slate-600 font-medium">Days</span>
              <button
                onClick={handleUpdateRetention}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold"
              >
                Save Policy
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
