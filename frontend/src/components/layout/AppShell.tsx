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
  Search,
  Bell,
  HelpCircle,
  CheckCircle2,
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
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  const navGroups = [
    {
      group: "Intelligence & Analytics",
      items: [
        { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
        { label: "AI Analytics", href: "/analytics", icon: Sparkles },
        { label: "Intelligence", href: "/intelligence", icon: LineChart },
        { label: "Dashboards", href: "/dashboards", icon: PieChart },
      ],
    },
    {
      group: "Data & Governance",
      items: [
        { label: "Data Explorer", href: "/datasets", icon: Database },
        { label: "Executive Reports", href: "/reports", icon: FileText },
      ],
    },
    {
      group: "Management",
      items: [
        { label: "Workspaces", href: "/workspaces", icon: Layers },
        { label: "Settings & RBAC", href: "/settings", icon: Settings },
      ],
    },
  ];

  const currentItem = navGroups
    .flatMap((g) => g.items)
    .find((i) => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href)));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white text-[#1E1B2E] border-r border-[#E9E2FF]">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-[#E9E2FF]">
        <div
          aria-hidden="true"
          className="h-8 w-8 rounded-xl bg-[#7552D8] bg-gradient-primary flex items-center justify-center text-white font-black text-sm shadow-sm shadow-[#8B6CE8]/20"
        >
          DP
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-[#1E1B2E] text-base leading-tight tracking-tight">
            DataPilot AI
          </span>
          <span className="text-[11px] text-[#7552D8] font-semibold">Enterprise BI</span>
        </div>
      </div>

      {/* Workspace Switcher */}
      <div className="px-4 py-3.5 border-b border-[#E9E2FF] relative">
        <label className="text-[10px] uppercase font-bold text-[#77718A] tracking-wider block mb-1.5">
          Active Workspace
        </label>
        <button
          onClick={() => setWsDropdownOpen(!wsDropdownOpen)}
          className="w-full flex items-center justify-between px-3 py-2 bg-[#F8F6FF] hover:bg-[#F3EEFF] border border-[#E9E2FF] rounded-xl text-xs font-semibold text-[#1E1B2E] transition-all duration-150"
        >
          <span className="truncate">{activeWorkspace?.name || "Select Workspace"}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[#77718A] shrink-0 ml-1" />
        </button>

        {wsDropdownOpen && (
          <div className="absolute left-4 right-4 top-[72px] z-50 bg-white border border-[#E9E2FF] rounded-xl shadow-card py-1 text-xs animate-in fade-in zoom-in-95 duration-150">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                onClick={() => {
                  setActiveWorkspaceId(ws.id);
                  setWsDropdownOpen(false);
                }}
                className={cn(
                  "w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#F8F6FF] transition-colors",
                  ws.id === activeWorkspaceId
                    ? "text-[#8B6CE8] font-bold bg-[#F3EEFF]"
                    : "text-[#1E1B2E]"
                )}
              >
                <span className="truncate">{ws.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F3EEFF] text-[#8B6CE8] uppercase font-semibold">
                  {ws.role}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Nav Menu */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.group} className="space-y-1">
            <p className="px-3 text-[10px] uppercase font-bold tracking-wider text-[#77718A] mb-1.5">
              {group.group}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-150",
                    isActive
                      ? "bg-[#F3EEFF] text-[#6438C8] font-semibold shadow-xs"
                      : "text-[#77718A] hover:text-[#1E1B2E] hover:bg-[#F8F6FF]"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isActive ? "text-[#6438C8]" : "text-[#77718A]"
                    )}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* User Profile Footer */}
      <div className="p-4 border-t border-[#E9E2FF] flex items-center justify-between bg-white">
        <div className="flex items-center gap-2.5 overflow-hidden">
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name || "User Avatar"}
              className="h-8 w-8 rounded-full object-cover border border-[#E9E2FF] shrink-0"
            />
          ) : (
            <div
              role="img"
              aria-label={`Avatar for ${user?.name || "User"}`}
              className="h-8 w-8 rounded-full bg-[#F3EEFF] border border-[#E9E2FF] flex items-center justify-center text-xs font-bold text-[#6438C8] shrink-0"
            >
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
          )}
          <div className="flex flex-col truncate">
            <span className="text-xs font-semibold text-[#1E1B2E] truncate">{user?.name}</span>
            <span className="text-[11px] text-[#77718A] truncate">{user?.email}</span>
          </div>
        </div>
        <button
          onClick={logout}
          title="Sign out"
          aria-label="Sign out"
          className="p-1.5 text-[#77718A] hover:text-[#E05252] hover:bg-[#F8F6FF] rounded-lg transition-colors"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-white overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 flex-col shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#1E1B2E]/30 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-xs flex-1 flex flex-col bg-white shadow-hover">
            <div className="absolute top-3 right-3 z-10">
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-[#77718A] hover:text-[#1E1B2E] rounded-lg hover:bg-[#F3EEFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#F8F6FF]">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-[#E9E2FF] flex items-center justify-between px-6 shrink-0 shadow-subtle z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1.5 text-[#77718A] hover:bg-[#F8F6FF] rounded-lg md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#77718A]">DataPilot</span>
              <span className="text-[#E9E2FF] text-xs">/</span>
              <h2 className="text-sm font-bold text-[#1E1B2E] truncate">
                {currentItem?.label || "Workspace"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Search */}
            <div className="relative hidden sm:flex items-center w-60 lg:w-72">
              <Search className="absolute left-3 h-3.5 w-3.5 text-[#77718A] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search datasets, queries... (⌘K)"
                className="w-full pl-9 pr-3 py-1.5 bg-[#F8F6FF] border border-[#E9E2FF] rounded-xl text-xs text-[#1E1B2E] placeholder:text-[#77718A]/60 focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20 transition-all"
              />
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotificationOpen(!notificationOpen)}
                className="p-2 text-[#77718A] hover:text-[#1E1B2E] hover:bg-[#F8F6FF] rounded-xl border border-[#E9E2FF] transition-colors relative"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#8B6CE8]" />
              </button>

              {notificationOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E9E2FF] rounded-2xl shadow-card py-3 px-4 z-50 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E9E2FF]">
                    <span className="text-xs font-bold text-[#1E1B2E]">Notifications</span>
                    <span className="text-[10px] text-[#8B6CE8] font-semibold cursor-pointer">
                      Mark all as read
                    </span>
                  </div>
                  <div className="py-2.5 space-y-2 text-xs">
                    <div className="flex items-start gap-2.5 p-1.5 hover:bg-[#F8F6FF] rounded-lg transition-colors">
                      <div className="h-6 w-6 rounded-md bg-[#16A36A]/10 text-[#16A36A] flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="font-semibold text-[#1E1B2E]">DuckDB In-Memory Ready</p>
                        <p className="text-[11px] text-[#77718A]">
                          Security sandbox active with 512MB RAM cap.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Role Badge */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EEFF] border border-[#E9E2FF] text-xs font-semibold text-[#6438C8]">
              <UserCheck className="h-3.5 w-3.5" />
              <span className="capitalize">{role || "analyst"}</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 sm:p-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
