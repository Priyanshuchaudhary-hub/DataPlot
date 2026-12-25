import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "destructive" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#A58AF8]/30";

  const sizeStyles = {
    sm: "px-3 py-1.5 text-xs gap-1.5 h-8",
    md: "px-4 py-2 text-sm gap-2 h-10",
    lg: "px-6 py-3 text-base gap-2.5 h-12",
  };

  const variantStyles = {
    primary:
      "bg-[#7552D8] bg-gradient-primary text-white shadow-sm shadow-[#8B6CE8]/20 hover:shadow-md hover:shadow-[#8B6CE8]/30 hover:opacity-95",
    secondary:
      "bg-white border border-[#E9E2FF] text-[#6438C8] hover:bg-[#F3EEFF] hover:border-[#A58AF8] shadow-subtle",
    ghost:
      "bg-transparent text-[#1E1B2E] hover:bg-[#F3EEFF] hover:text-[#8B6CE8]",
    destructive:
      "bg-[#E05252] text-white hover:bg-[#c94242] shadow-sm",
    outline:
      "bg-white border border-[#E9E2FF] text-[#1E1B2E] hover:border-[#A58AF8] hover:text-[#8B6CE8] shadow-subtle",
  };

  return (
    <button
      className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <svg
          className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
      ) : icon ? (
        <span className="shrink-0">{icon}</span>
      ) : null}
      {children}
    </button>
  );
}

export function PrimaryButton(props: ButtonProps) {
  return <Button variant="primary" {...props} />;
}

export function SecondaryButton(props: ButtonProps) {
  return <Button variant="secondary" {...props} />;
}

export function GhostButton(props: ButtonProps) {
  return <Button variant="ghost" {...props} />;
}
