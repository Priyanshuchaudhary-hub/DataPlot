import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { apiRequest } from "./api";
import { User } from "@/types";

export interface GoogleAuthResult {
  user: User;
  active_workspace_id: string | null;
  role: string | null;
  is_new_user: boolean;
  avatar_url?: string | null;
  providers: string[];
}

function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}

export function mapAuthError(err: any): string | null {
  if (!err) return null;
  if (process.env.NODE_ENV !== "production") {
    console.error("[Auth Error]", err);
  }

  const code = (err.code || err.message || "").toString();

  if (
    code.includes("auth/popup-closed-by-user") ||
    code.includes("auth/cancelled-popup-request")
  ) {
    return null; // Silent cancellation
  }

  if (code.includes("auth/popup-blocked")) {
    return "Popup was blocked by your browser. Please allow popups or use redirect.";
  }

  if (code.includes("auth/network-request-failed")) {
    return "Network error. Please check your connection and try again.";
  }

  if (
    code.includes("auth/api-key-not-valid") ||
    code.includes("auth/invalid-api-key") ||
    code.includes("auth/app-not-authorized") ||
    code.includes("auth/configuration-not-found") ||
    code.includes("auth/unauthorized-domain")
  ) {
    return "Google sign-in is currently unavailable. Please try again later.";
  }

  if (code.includes("AUTH_PROVIDER_UNAVAILABLE")) {
    return "Authentication service is temporarily unavailable. Please try again shortly.";
  }

  if (code.includes("INVALID_GOOGLE_TOKEN")) {
    return "Google authentication failed. Please sign in again.";
  }

  if (code.includes("DOMAIN_NOT_ALLOWED")) {
    return "Your email domain is not authorized to access DataPilot AI.";
  }

  if (code.includes("ACCOUNT_DISABLED")) {
    return "Your account has been disabled. Please contact your workspace administrator.";
  }

  if (code.includes("REAUTH_REQUIRED")) {
    return "Recent authentication required. Please sign in again with Google to proceed.";
  }

  return "An unexpected error occurred during sign-in. Please try again.";
}

export async function signInWithGoogle(): Promise<{ cancelled?: boolean; data?: GoogleAuthResult; error?: string }> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return { error: "Google sign-in is not configured." };
  }
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    let idToken: string;

    if (isMobileBrowser()) {
      await signInWithRedirect(auth, provider);
      return { cancelled: true }; // Page will redirect
    }

    try {
      const userCred = await signInWithPopup(auth, provider);
      idToken = await userCred.user.getIdToken();
    } catch (popupErr: any) {
      if (popupErr.code === "auth/popup-blocked") {
        await signInWithRedirect(auth, provider);
        return { cancelled: true };
      }
      if (
        popupErr.code === "auth/popup-closed-by-user" ||
        popupErr.code === "auth/cancelled-popup-request"
      ) {
        return { cancelled: true };
      }
      throw popupErr;
    }

    // Immediately sign out of Firebase so only backend HttpOnly cookies maintain the session
    await signOut(auth).catch(() => {});

    // Exchange ID token with DataPilot backend
    const res = await apiRequest<GoogleAuthResult>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken }),
    });

    return { data: res };
  } catch (err: any) {
    const friendlyMessage = mapAuthError(err);
    if (!friendlyMessage) {
      return { cancelled: true };
    }
    return { error: friendlyMessage };
  }
}

export async function handleRedirectAuthResult(): Promise<{ data?: GoogleAuthResult; error?: string } | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  try {
    const cred = await getRedirectResult(auth);
    if (!cred || !cred.user) return null;

    const idToken = await cred.user.getIdToken();
    await signOut(auth).catch(() => {});

    const res = await apiRequest<GoogleAuthResult>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken }),
    });

    return { data: res };
  } catch (err: any) {
    const friendlyMessage = mapAuthError(err);
    return friendlyMessage ? { error: friendlyMessage } : null;
  }
}

export async function linkGoogleAccount(): Promise<{ success?: boolean; error?: string }> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return { error: "Google sign-in is not configured." };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    await signOut(auth).catch(() => {});

    await apiRequest("/auth/google/link", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken }),
    });

    return { success: true };
  } catch (err: any) {
    const friendlyMessage = mapAuthError(err);
    return { error: friendlyMessage || "Failed to link Google account." };
  }
}

export async function unlinkGoogleAccount(): Promise<{ success?: boolean; error?: string }> {
  try {
    await apiRequest("/auth/google/link", {
      method: "DELETE",
    });
    return { success: true };
  } catch (err: any) {
    const friendlyMessage = mapAuthError(err);
    return { error: friendlyMessage || "Failed to unlink Google account." };
  }
}

export async function setPasswordWithGoogle(password: string): Promise<{ success?: boolean; error?: string }> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return { error: "Google sign-in is not configured." };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    await signOut(auth).catch(() => {});

    await apiRequest("/auth/password/set", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken, password }),
    });

    return { success: true };
  } catch (err: any) {
    const friendlyMessage = mapAuthError(err);
    return { error: friendlyMessage || "Failed to set password." };
  }
}
