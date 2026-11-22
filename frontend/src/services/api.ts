const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";

interface RequestOptions extends RequestInit {
  workspaceId?: string;
}

export class ApiError extends Error {
  code: string;
  details: Record<string, any>;
  status: number;

  constructor(code: string, message: string, status: number, details: Record<string, any> = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? match[2] : null;
}

export async function apiRequest<T = any>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  // Inject CSRF token on state-changing methods
  if (options.method && ["POST", "PUT", "PATCH", "DELETE"].includes(options.method.toUpperCase())) {
    const csrf = getCookie("csrf_token");
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }

  // Inject active workspace header if present
  if (options.workspaceId) {
    headers.set("X-Workspace-Id", options.workspaceId);
  } else if (typeof window !== "undefined") {
    const activeWs = localStorage.getItem("datapilot_active_workspace");
    if (activeWs) {
      headers.set("X-Workspace-Id", activeWs);
    }
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include", // Send & receive HttpOnly cookies
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorInfo = data.error || {};
    throw new ApiError(
      errorInfo.code || "UNKNOWN_ERROR",
      errorInfo.message || `Request failed with status ${response.status}`,
      response.status,
      errorInfo.details || {}
    );
  }

  return data.data !== undefined ? data.data : data;
}
