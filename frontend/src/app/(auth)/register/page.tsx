"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useAuthProviders } from "@/hooks/useAuthProviders";
import { apiRequest } from "@/services/api";
import { signInWithGoogle, handleRedirectAuthResult } from "@/services/auth";
import { isGoogleAuthEnabled, isFirebaseConfigured } from "@/lib/firebase";
import { InputField } from "@/components/ui/InputField";
import { PrimaryButton } from "@/components/ui/Button";
import { GoogleButton } from "@/components/ui/GoogleButton";
import { User, Mail, Lock } from "lucide-react";

function sanitizeNextUrl(next: string | null): string {
  if (!next) return "/dashboard";
  const trimmed = next.trim();
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !trimmed.includes(":") &&
    !trimmed.includes("\\")
  ) {
    return trimmed;
  }
  return "/dashboard";
}

function getNextParam(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("next");
}

export default function RegisterPage() {
  const { refetchUser } = useAuth();
  const providers = useAuthProviders();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    // Check if user just returned from a mobile Google redirect sign-in
    async function checkRedirect() {
      if (!isGoogleAuthEnabled || !isFirebaseConfigured) return;
      const res = await handleRedirectAuthResult();
      if (res?.data) {
        await refetchUser();
        const nextParam = getNextParam();
        const target = res.data.is_new_user
          ? sanitizeNextUrl(nextParam || "/datasets")
          : sanitizeNextUrl(nextParam);
        window.location.href = target;
      } else if (res?.error) {
        setError(res.error);
      }
    }
    checkRedirect();
  }, [refetchUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      await refetchUser();
      window.location.href = sanitizeNextUrl(getNextParam() || "/datasets");
    } catch (err: any) {
      setError(err.message || "Failed to register account.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setError(null);
    setGoogleLoading(true);

    try {
      const result = await signInWithGoogle();
      if (result.data) {
        await refetchUser();
        const nextParam = getNextParam();
        const target = result.data.is_new_user
          ? sanitizeNextUrl(nextParam || "/datasets")
          : sanitizeNextUrl(nextParam);
        window.location.href = target;
      } else if (result.error) {
        setError(result.error);
      }
    } catch (err: any) {
      setError(err.message || "Google registration failed. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const isDev = process.env.NODE_ENV !== "production";
  const canUseGoogle = isGoogleAuthEnabled && isFirebaseConfigured && providers.google;
  const showDisabledInDev = isDev && isGoogleAuthEnabled && (!isFirebaseConfigured || !providers.google);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F6FF] px-4 selection:bg-[#F3EEFF] selection:text-[#8B6CE8]">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-card border border-[#E9E2FF] p-8 sm:p-10">
        <div className="flex flex-col items-center mb-8 text-center">
          <div
            aria-hidden="true"
            className="h-12 w-12 rounded-2xl bg-[#7552D8] bg-gradient-primary flex items-center justify-center text-white font-black text-xl mb-3 shadow-md shadow-[#8B6CE8]/30"
          >
            DP
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B2E] tracking-tight">
            Create DataPilot Account
          </h1>
          <p className="text-xs sm:text-sm text-[#77718A] mt-1.5">
            Instant conversational BI with zero manual SQL
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-[#E05252]/10 border border-[#E05252]/20 text-xs font-semibold text-[#E05252]">
            {error}
          </div>
        )}

        {(canUseGoogle || showDisabledInDev) && (
          <div className="space-y-5 mb-5">
            <GoogleButton
              onClick={handleGoogleSignIn}
              loading={googleLoading}
              disabled={loading || googleLoading || showDisabledInDev}
              tooltip={showDisabledInDev ? "Google sign-in is not configured" : undefined}
              text="Sign up with Google"
            />

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E9E2FF] w-full" />
              <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#77718A] absolute">
                or continue with email
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <InputField
            label="Full Name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ada Lovelace"
            icon={<User className="h-4 w-4" />}
          />

          <InputField
            label="Work Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="analyst@company.com"
            icon={<Mail className="h-4 w-4" />}
          />

          <InputField
            label="Password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            icon={<Lock className="h-4 w-4" />}
          />

          <PrimaryButton
            type="submit"
            loading={loading}
            disabled={loading || googleLoading}
            className="w-full py-3 h-11 text-sm font-semibold rounded-xl"
          >
            Create Free Account
          </PrimaryButton>
        </form>

        <div className="mt-8 pt-6 border-t border-[#E9E2FF] text-center text-xs text-[#77718A]">
          Already have an account?{" "}
          <Link href="/login" className="text-[#7552D8] hover:text-[#6438C8] font-bold">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
