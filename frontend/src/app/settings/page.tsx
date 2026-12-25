"use client";

import React, { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/services/api";
import { linkGoogleAccount, unlinkGoogleAccount, setPasswordWithGoogle } from "@/services/auth";
import { WorkspaceMember } from "@/types";
import { Settings, Users, Shield, UserPlus, Trash2, Key, Check, AlertCircle, Link2, Unlink } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui/Button";
import { InputField } from "@/components/ui/InputField";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";

export default function SettingsPage() {
  const { user, activeWorkspaceId, workspaces, role, refetchWorkspaces, refetchUser } = useAuth();
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState("analyst");
  const [loading, setLoading] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);

  // Identity / Auth Linking states
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSetPasswordModalOpen, setIsSetPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [setPasswordLoading, setSetPasswordLoading] = useState(false);
  const [setPasswordError, setSetPasswordError] = useState<string | null>(null);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const hasPassword = user?.providers?.includes("password") ?? false;
  const hasGoogle = user?.providers?.includes("google") ?? false;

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

  const handleLinkGoogle = async () => {
    setAuthActionLoading(true);
    setAuthFeedback(null);
    try {
      const res = await linkGoogleAccount();
      if (res.error) {
        setAuthFeedback({ type: "error", message: res.error });
      } else {
        await refetchUser();
        setAuthFeedback({ type: "success", message: "Google account successfully linked!" });
      }
    } catch (err: any) {
      setAuthFeedback({ type: "error", message: err.message || "Failed to link Google account." });
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleUnlinkGoogle = async () => {
    if (!hasPassword) {
      alert("You must set a password before unlinking your Google account.");
      return;
    }
    if (!confirm("Are you sure you want to unlink your Google account?")) return;

    setAuthActionLoading(true);
    setAuthFeedback(null);
    try {
      const res = await unlinkGoogleAccount();
      if (res.error) {
        setAuthFeedback({ type: "error", message: res.error });
      } else {
        await refetchUser();
        setAuthFeedback({ type: "success", message: "Google account unlinked successfully." });
      }
    } catch (err: any) {
      setAuthFeedback({ type: "error", message: err.message || "Failed to unlink Google account." });
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleSetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setSetPasswordError("Password must be at least 8 characters long.");
      return;
    }
    setSetPasswordError(null);
    setSetPasswordLoading(true);

    try {
      const res = await setPasswordWithGoogle(newPassword);
      if (res.error) {
        setSetPasswordError(res.error);
      } else {
        await refetchUser();
        setIsSetPasswordModalOpen(false);
        setNewPassword("");
        setAuthFeedback({ type: "success", message: "Account password successfully created!" });
      }
    } catch (err: any) {
      setSetPasswordError(err.message || "Failed to set password.");
    } finally {
      setSetPasswordLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-4xl">
        {/* Header */}
        <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] flex items-center gap-2.5 tracking-tight">
            <Settings className="h-6 w-6 text-[#7552D8]" /> Workspace Settings & Security
          </h1>
          <p className="text-xs sm:text-sm text-[#77718A] mt-1.5">
            Manage multi-tenant access permissions, sign-in methods, and data retention policies.
          </p>
        </div>

        {/* User Profile & Linked Authentication Methods */}
        <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#E9E2FF]">
            <h2 className="text-base font-bold text-[#1E1B2E] flex items-center gap-2">
              <Key className="h-4 w-4 text-[#7552D8]" /> Account & Sign-In Methods
            </h2>
            <Badge variant="primary" size="sm">
              Role: {role}
            </Badge>
          </div>

          {authFeedback && (
            <div
              className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                authFeedback.type === "success"
                  ? "bg-[#E8F6F0] text-[#166534] border border-[#166534]/20"
                  : "bg-[#E05252]/10 text-[#E05252] border border-[#E05252]/20"
              }`}
            >
              {authFeedback.type === "success" ? (
                <Check className="h-4 w-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
              )}
              {authFeedback.message}
            </div>
          )}

          {/* Profile Details */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8F6FF] border border-[#E9E2FF]">
            <div className="flex items-center gap-4">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name || "User Avatar"}
                  className="w-14 h-14 rounded-2xl object-cover border border-[#E9E2FF] shadow-subtle"
                />
              ) : (
                <div
                  role="img"
                  aria-label="User Avatar"
                  className="w-14 h-14 rounded-2xl bg-[#F3EEFF] text-[#6438C8] flex items-center justify-center font-bold text-xl border border-[#E9E2FF] shadow-subtle"
                >
                  {user?.name?.charAt(0).toUpperCase() || "U"}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#1E1B2E]">{user?.name}</h3>
                  {user?.email_verified && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E8F6F0] text-[#166534]">
                      Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#77718A] font-mono mt-0.5">{user?.email}</p>
              </div>
            </div>
          </div>

          {/* Providers List */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#77718A]">
              Connected Identity Providers
            </h3>

            {/* Email/Password Row */}
            <div className="flex items-center justify-between p-4 rounded-xl border border-[#E9E2FF] bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F8F6FF] text-[#7552D8] flex items-center justify-center border border-[#E9E2FF]">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#1E1B2E]">Email & Password</div>
                  <div className="text-[11px] text-[#77718A]">
                    {hasPassword ? "Password is active" : "No password set (Google sign-in only)"}
                  </div>
                </div>
              </div>

              <div>
                {hasPassword ? (
                  <Badge variant="success" size="sm">
                    Enabled
                  </Badge>
                ) : (
                  <SecondaryButton
                    onClick={() => setIsSetPasswordModalOpen(true)}
                    size="sm"
                    className="text-xs font-semibold"
                  >
                    Set Password
                  </SecondaryButton>
                )}
              </div>
            </div>

            {/* Google Identity Row */}
            <div className="flex items-center justify-between p-4 rounded-xl border border-[#E9E2FF] bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F8F6FF] flex items-center justify-center border border-[#E9E2FF]">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#1E1B2E]">Google Account</div>
                  <div className="text-[11px] text-[#77718A]">
                    {hasGoogle
                      ? "Connected with Firebase Authentication"
                      : "Sign in with one-click using Google"}
                  </div>
                </div>
              </div>

              <div>
                {hasGoogle ? (
                  <button
                    onClick={handleUnlinkGoogle}
                    disabled={authActionLoading || !hasPassword}
                    title={
                      !hasPassword
                        ? "You must set a password before unlinking Google"
                        : "Unlink Google account"
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E9E2FF] text-xs font-semibold text-[#77718A] hover:text-[#E05252] hover:bg-[#F8F6FF] disabled:opacity-50 transition-colors"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    Unlink
                  </button>
                ) : (
                  <PrimaryButton
                    onClick={handleLinkGoogle}
                    loading={authActionLoading}
                    size="sm"
                    className="text-xs font-semibold"
                    icon={<Link2 className="w-3.5 h-3.5" />}
                  >
                    Link Google
                  </PrimaryButton>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Team Members */}
        <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#E9E2FF]">
            <h2 className="text-base font-bold text-[#1E1B2E] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#7552D8]" /> Team Members & RBAC
            </h2>
            <Badge variant="primary" size="sm">
              Role: {role}
            </Badge>
          </div>

          {/* Add Member Form (Admin/Owner only) */}
          {(role === "owner" || role === "admin") && (
            <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="flex-1 px-4 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="px-3.5 py-2.5 bg-white border border-[#E9E2FF] rounded-xl text-xs font-medium text-[#1E1B2E] focus:outline-none focus:border-[#A58AF8]"
              >
                <option value="analyst">Analyst (Upload, Clean, Query)</option>
                <option value="admin">Admin (Manage Members & Settings)</option>
                <option value="viewer">Viewer (Read-Only)</option>
              </select>
              <PrimaryButton
                type="submit"
                loading={loading}
                icon={<UserPlus className="h-3.5 w-3.5" />}
                className="py-2.5 px-5 h-10 text-xs font-bold"
              >
                Add Member
              </PrimaryButton>
            </form>
          )}

          {/* Members Table */}
          <div className="overflow-x-auto border border-[#E9E2FF] rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F6FF] text-[#77718A] uppercase font-semibold border-b border-[#E9E2FF]">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Assigned Role</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2FF]/60">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8F6FF]/60 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-[#1E1B2E]">{m.name}</td>
                    <td className="px-5 py-3.5 text-[#77718A] font-mono">{m.email}</td>
                    <td className="px-5 py-3.5">
                      {role === "owner" && m.role !== "owner" ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleUpdateRole(m.user_id, e.target.value)}
                          className="px-2.5 py-1 bg-white border border-[#E9E2FF] rounded-lg text-xs font-medium capitalize focus:outline-none focus:border-[#A58AF8]"
                        >
                          <option value="admin">Admin</option>
                          <option value="analyst">Analyst</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <Badge variant="secondary" size="sm">
                          {m.role}
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {role === "owner" && m.role !== "owner" && (
                        <button
                          onClick={() => handleRemoveMember(m.user_id)}
                          className="p-1.5 text-[#77718A] hover:text-[#E05252] hover:bg-[#F8F6FF] rounded-lg transition-colors"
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
        </div>

        {/* Data Retention */}
        {(role === "owner" || role === "admin") && (
          <div className="bg-white p-7 sm:p-8 rounded-3xl border border-[#E9E2FF] shadow-card space-y-5">
            <h2 className="text-base font-bold text-[#1E1B2E] flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#7552D8]" /> Data Retention Policy
            </h2>
            <p className="text-xs text-[#77718A]">
              Configure automatic archival and deletion of query logs and temporary reports older than the specified retention window.
            </p>
            <div className="flex items-center gap-3 max-w-sm">
              <input
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="px-3.5 py-2 bg-white border border-[#E9E2FF] rounded-xl text-xs font-bold text-[#1E1B2E] w-28 focus:outline-none focus:border-[#A58AF8]"
              />
              <span className="text-xs text-[#1E1B2E] font-medium">Days</span>
              <PrimaryButton onClick={handleUpdateRetention} size="sm">
                Save Policy
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>

      {/* Set Password Modal for Google-only users */}
      <Modal
        isOpen={isSetPasswordModalOpen}
        onClose={() => setIsSetPasswordModalOpen(false)}
        title="Set Account Password"
      >
        <form onSubmit={handleSetPasswordSubmit} className="space-y-4">
          <p className="text-xs text-[#77718A]">
            You registered using Google Sign-In. Setting a password allows you to log in with either your email and password or Google. A quick Google popup will verify your identity.
          </p>

          {setPasswordError && (
            <div className="p-3 rounded-xl bg-[#E05252]/10 border border-[#E05252]/20 text-xs font-semibold text-[#E05252]">
              {setPasswordError}
            </div>
          )}

          <InputField
            label="New Password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
            helperText="Minimum 8 characters"
          />

          <div className="flex items-center justify-end gap-3 pt-3">
            <SecondaryButton
              type="button"
              onClick={() => setIsSetPasswordModalOpen(false)}
              disabled={setPasswordLoading}
              size="sm"
            >
              Cancel
            </SecondaryButton>
            <PrimaryButton
              type="submit"
              loading={setPasswordLoading}
              size="sm"
            >
              Verify & Save Password
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
