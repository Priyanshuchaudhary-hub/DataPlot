"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { User, Workspace } from "@/types";
import { apiRequest } from "@/services/api";

interface AuthContextType {
  user: User | null;
  activeWorkspaceId: string | null;
  role: string | null;
  workspaces: Workspace[];
  isLoading: boolean;
  setActiveWorkspaceId: (id: string) => void;
  refetchUser: () => Promise<void>;
  refetchWorkspaces: () => Promise<Workspace[] | void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchWorkspaces = async () => {
    try {
      const list = await apiRequest<Workspace[]>("/workspaces");
      setWorkspaces(list || []);
      return list;
    } catch {
      setWorkspaces([]);
      return [];
    }
  };

  const fetchUser = async () => {
    try {
      // Ensure CSRF cookie is initialized
      await apiRequest("/auth/csrf").catch(() => {});
      const me = await apiRequest<{ user: User; active_workspace_id: string; role: string; avatar_url?: string | null; email_verified?: boolean; providers?: string[] }>("/auth/me");
      setUser({
        ...me.user,
        avatar_url: me.avatar_url ?? me.user.avatar_url,
        email_verified: me.email_verified ?? me.user.email_verified,
        providers: me.providers ?? me.user.providers ?? ["password"]
      });
      const list = await fetchWorkspaces();
      const savedWs = typeof window !== "undefined" ? localStorage.getItem("datapilot_active_workspace") : null;
      const wsId =
        [savedWs, me.active_workspace_id].find((candidate) => candidate && list.some((w) => w.id === candidate)) ??
        list[0]?.id ??
        me.active_workspace_id;
      setActiveWorkspaceIdState(wsId);
      setRole(list.find((w) => w.id === wsId)?.role ?? me.role);
      if (typeof window !== "undefined" && wsId) {
        localStorage.setItem("datapilot_active_workspace", wsId);
      }
    } catch {
      setUser(null);
      setActiveWorkspaceIdState(null);
      setRole(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const setActiveWorkspaceId = (id: string) => {
    setActiveWorkspaceIdState(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("datapilot_active_workspace", id);
    }
    const matched = workspaces.find((w) => w.id === id);
    if (matched) {
      setRole(matched.role);
    }
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setActiveWorkspaceIdState(null);
      setRole(null);
      setWorkspaces([]);
      if (typeof window !== "undefined") {
        localStorage.removeItem("datapilot_active_workspace");
        window.location.href = "/login";
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeWorkspaceId,
        role,
        workspaces,
        isLoading,
        setActiveWorkspaceId,
        refetchUser: fetchUser,
        refetchWorkspaces: fetchWorkspaces,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
