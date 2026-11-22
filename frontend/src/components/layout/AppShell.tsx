"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  Database,
  Sparkles,
  LineChart,
  PieChart,
  FileText,
  Settings,
  LogOut,
  ChevronDown,
  Menu,
  X,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { user, activeWorkspaceId, role, workspaces, setActiveWorkspaceId, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  const navItems = [
    { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
    { label: "Workspaces", href: "/workspaces", icon: Layers },
    { label: "Data Explorer", href: "/datasets", icon: Database },
    { label: "AI Analytics", href: "/analytics", icon: Sparkles },
    { label: "Intelligence", href: "/intelligence", icon: LineChart },
    { label: "Dashboards", href: "/dashboards", icon: PieChart },
    { label: "Reports", href: "/reports", icon: FileText },
    { label: "Settings", href: "/settings", icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 border-r border-slate-800">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800">
        <div className="h-8 w-8 rounded-lg bg-emerald-500 flex items-center justify-center text-slate-950 font-black text-lg">
          DP
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-white text-base leading-tight">DataPilot AI</span>
          <span className="text-[11px] text-slate-400 font-medium">Enterprise BI</span>
        </div>
      </div>

      {/* Workspace Switcher */}
      <div className="px-4 py-3 border-b border-slate-800 relative">
        <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block mb-1">
          Active Workspace
        </label>
        <button
          onClick={() => setWsDropdownOpen(!wsDropdownOpen)}
          className="w-full flex items-center justify-between px-3 py-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 rounded-lg text-xs font-medium text-white transition"
        >
          <span className="truncate">{activeWorkspace?.name || "Select Workspace"}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0 ml-1" />
        </button>

        {wsDropdownOpen && (
          <div className="absolute left-4 right-4 top-[68px] z-50 bg-slate-800 border border-slate-700 rounded-lg shadow-xl py-1 text-xs">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                onClick={() => {
                  setActiveWorkspaceId(ws.id);
                  setWsDropdownOpen(false);
                }}
                className={cn(
                  "w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-700 transition",
                  ws.id === activeWorkspaceId && "text-emerald-400 font-semibold"
                )}
              >
                <span className="truncate">{ws.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 uppercase">
                  {ws.role}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Nav Menu */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition",
                isActive
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-4 border-t border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 overflow-hidden">
          <div className="h-7 w-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold text-slate-200">
            {user?.name?.[0]?.toUpperCase() || "U"}
          </div>
          <div className="flex flex-col truncate">
            <span className="text-xs font-medium text-slate-200 truncate">{user?.name}</span>
            <span className="text-[10px] text-slate-500 truncate">{user?.email}</span>
          </div>
        </div>
        <button
          onClick={logout}
          title="Sign out"
          className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md transition"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 flex-col shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-xs flex-1 flex flex-col bg-slate-900">
            <div className="absolute top-2 right-2">
              <button
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-sm font-semibold text-slate-800">
              {navItems.find((i) => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href)))?.label || "Workspace"}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs text-slate-600">
              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span className="capitalize font-medium">{role || "analyst"}</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-50">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
