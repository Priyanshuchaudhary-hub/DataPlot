import React from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon: React.ReactNode;
  trend?: {
    value: string;
    positive?: boolean;
  };
  highlight?: boolean;
  className?: string;
}

export function StatCard({
  title,
  value,
  description,
  icon,
  trend,
  highlight = false,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "bg-white rounded-2xl border border-[#E9E2FF] p-5.5 shadow-subtle hover:shadow-card transition-all duration-200 flex flex-col justify-between relative overflow-hidden group",
        highlight && "ring-1 ring-[#A58AF8]/30 border-[#A58AF8]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#77718A]">{title}</p>
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1B2E]">{value}</p>
        </div>
        <div className="h-11 w-11 rounded-xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
          {icon}
        </div>
      </div>

      {(description || trend) && (
        <div className="flex items-center gap-2 pt-2 border-t border-[#E9E2FF]/60 text-xs">
          {trend && (
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 rounded-md font-semibold text-[11px]",
                trend.positive
                  ? "bg-[#16A36A]/10 text-[#166534]"
                  : "bg-[#E05252]/10 text-[#E05252]"
              )}
            >
              {trend.value}
            </span>
          )}
          {description && <span className="text-[#77718A] truncate">{description}</span>}
        </div>
      )}
    </div>
  );
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: ChartCardProps) {
  return (
    <div
      className={cn(
        "bg-white rounded-2xl border border-[#E9E2FF] p-6 shadow-subtle hover:shadow-card transition-all duration-200",
        className
      )}
    >
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-semibold text-[#1E1B2E]">{title}</h3>
          {subtitle && <p className="text-xs text-[#77718A] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div>{children}</div>
    </div>
  );
}

interface ActivityCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  timestamp: string;
  statusBadge?: React.ReactNode;
}

export function ActivityItem({
  icon,
  title,
  subtitle,
  timestamp,
  statusBadge,
}: ActivityCardProps) {
  return (
    <div className="flex items-center justify-between py-3 px-2 hover:bg-[#F8F6FF] rounded-xl transition-colors group">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-9 w-9 rounded-lg bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1E1B2E] truncate group-hover:text-[#8B6CE8] transition-colors">
            {title}
          </p>
          <p className="text-xs text-[#77718A] truncate">{subtitle}</p>
        </div>
      </div>
      <div className="flex items-center gap-2.5 shrink-0 ml-4">
        <span className="text-xs text-[#77718A]">{timestamp}</span>
        {statusBadge}
      </div>
    </div>
  );
}
