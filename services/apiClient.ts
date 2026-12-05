// PrepIQ Unified API Client
// Connects frontend to FastAPI backend with automatic Bearer token injection and resilient offline fallback

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000/api";

export async function apiFetch<T>(
  endpoint: string,
  options?: {
    method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
    body?: any;
    headers?: Record<string, string>;
    mockFallback?: () => T;
  }
): Promise<T> {
  const method = options?.method || "GET";
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${BASE_URL.replace(/\/$/, "")}${cleanEndpoint}`;

  let token: string | null = null;
  if (typeof window !== "undefined") {
    token =
      localStorage.getItem("prepiq_auth_token") ||
      sessionStorage.getItem("prepiq_auth_token");
  }

  const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(!isFormData && { "Content-Type": "application/json" }),
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options?.headers,
  };

  try {
    const res = await fetch(url, {
      method,
      headers: isFormData ? (token ? { Authorization: `Bearer ${token}` } : undefined) : headers,
      body: isFormData ? options.body : (options?.body ? JSON.stringify(options.body) : undefined),
    });

    if (res.ok) {
      if (res.status === 204) {
        return {} as T;
      }
      return (await res.json()) as T;
    }

    // If server responded with error code, attempt mock fallback if available
    if (options?.mockFallback) {
      return options.mockFallback();
    }
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData?.detail || errorData?.message || `HTTP ${res.status}`);
  } catch (error) {
    // If backend is unreachable or threw error, seamlessly provide fallback
    if (options?.mockFallback) {
      return options.mockFallback();
    }
    throw error;
  }
}

// Preserve backward-compatible mockFetch alias
export const mockFetch = apiFetch;
export { BASE_URL };
