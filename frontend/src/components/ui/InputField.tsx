import React from "react";
import { cn } from "@/lib/utils";

export interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  icon?: React.ReactNode;
}

export function InputField({
  className,
  label,
  helperText,
  error,
  icon,
  id,
  ...props
}: InputFieldProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold uppercase tracking-wider text-[#77718A]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <div className="absolute left-3.5 text-[#77718A] pointer-events-none flex items-center">
            {icon}
          </div>
        )}
        <input
          id={inputId}
          className={cn(
            "w-full bg-white text-[#1E1B2E] placeholder:text-[#77718A]/50 border border-[#E9E2FF] rounded-xl text-sm transition-all duration-200 py-2.5 px-3.5 focus:outline-none focus:border-[#A58AF8] focus:ring-2 focus:ring-[#A58AF8]/20 disabled:bg-[#F8F6FF] disabled:text-[#77718A] disabled:cursor-not-allowed shadow-subtle",
            icon && "pl-10",
            error && "border-[#E05252] focus:border-[#E05252] focus:ring-[#E05252]/20",
            className
          )}
          {...props}
        />
      </div>
      {error ? (
        <p className="text-xs text-[#E05252] font-medium">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[#77718A]">{helperText}</p>
      ) : null}
    </div>
  );
}
