"use client";

import { useState, useEffect } from "react";
import { apiRequest } from "@/services/api";

export interface AuthProvidersState {
  password: boolean;
  google: boolean;
  firebaseProjectId: string | null;
  isLoading: boolean;
}

export function useAuthProviders(): AuthProvidersState {
  const [providers, setProviders] = useState<AuthProvidersState>({
    password: true,
    google: false,
    firebaseProjectId: null,
    isLoading: true,
  });

  useEffect(() => {
    let mounted = true;

    async function fetchProviders() {
      try {
        const res = await apiRequest<{ password: boolean; google: boolean; firebase_project_id: string | null }>(
          "/auth/providers"
        );
        if (!mounted) return;

        const backendProjectId = res.firebase_project_id;
        const frontendProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

        if (
          process.env.NODE_ENV !== "production" &&
          backendProjectId &&
          frontendProjectId &&
          backendProjectId !== frontendProjectId
        ) {
          console.warn(
            `[Auth Providers Warning] Frontend project ID ("${frontendProjectId}") ` +
            `does not match backend project ID ("${backendProjectId}"). ` +
            `This can cause token verification failures (INVALID_GOOGLE_TOKEN).`
          );
        }

        setProviders({
          password: res.password ?? true,
          google: !!res.google,
          firebaseProjectId: backendProjectId,
          isLoading: false,
        });
      } catch (err) {
        if (!mounted) return;
        // In case backend is unreachable or doesn't support the route yet, fallback safely
        setProviders({
          password: true,
          google: false,
          firebaseProjectId: null,
          isLoading: false,
        });
      }
    }

    fetchProviders();

    return () => {
      mounted = false;
    };
  }, []);

  return providers;
}
