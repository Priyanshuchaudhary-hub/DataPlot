import React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "success" | "warning" | "error" | "outline";
  size?: "sm" | "md";
  className?: string;
}

export function Badge({
  children,
  variant = "primary",
  size = "md",
  className,
}: BadgeProps) {
  const variantStyles = {
    primary: "bg-[#F3EEFF] text-[#6438C8] border border-[#E9E2FF]",
    secondary: "bg-[#F8F6FF] text-[#1E1B2E] border border-[#E9E2FF]",
    success: "bg-[#16A36A]/10 text-[#166534] border border-[#16A36A]/20",
    warning: "bg-[#E9A23B]/10 text-[#92400E] border border-[#E9A23B]/20",
    error: "bg-[#E05252]/10 text-[#991B1B] border border-[#E05252]/20",
    outline: "bg-white text-[#77718A] border border-[#E9E2FF]",
  };

  const sizeStyles = {
    sm: "text-[10px] px-2 py-0.5 font-medium rounded-md",
    md: "text-xs px-2.5 py-1 font-semibold rounded-lg",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-sans uppercase tracking-wider",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
    >
      {children}
    </span>
  );
}
