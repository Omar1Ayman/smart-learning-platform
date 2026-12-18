import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "@/lib/auth/store";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // required so the httpOnly refresh cookie is sent
  // A cold/slow backend must surface an error state, never an endless
  // skeleton (reload hang 30-96s in click audit 2026-12-18).
  timeout: 15_000,
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface RefreshResult {
  access: string;
  sessionId: string | null;
  user?: import("@/types").CurrentUser;
}

let refreshPromise: Promise<RefreshResult | null> | null = null;

async function refreshAccessToken(): Promise<RefreshResult | null> {
  try {
    const { data } = await axios.post<{ access: string; session_id?: string; user?: import("@/types").CurrentUser }>(
      `${API_BASE_URL}/auth/refresh/`,
      {},
      { withCredentials: true, timeout: 10_000 }
    );
    return { access: data.access, sessionId: data.session_id ?? null, user: data.user };
  } catch (err) {
    const status = (err as AxiosError)?.response?.status;
    if (process.env.NODE_ENV === "development") {
      console.warn("[auth] refresh failed:", status, (err as AxiosError)?.response?.data);
    }
    // Only a definitive auth rejection means "no session". A timeout /
    // network failure / 5xx (cold backend waking up) must NOT log the
    // user out or bounce them to /login — surface it as unreachable
    // so the shell can offer retry with the session intact.
    if (status === 401 || status === 403) return null;
    throw err;
  }
}

function getRefreshedToken(): Promise<RefreshResult | null> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryableConfig | undefined;
    const isAuthEndpoint =
      original?.url?.includes("/auth/login") || original?.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && original && !original._retried && !isAuthEndpoint) {
      original._retried = true;

      let refreshed: RefreshResult | null = null;
      try {
        refreshed = await getRefreshedToken();
      } catch {
        // Backend unreachable (cold/timeout): keep the session, let the
        // caller surface a retryable error instead of clearing auth.
        return Promise.reject(error);
      }

      if (refreshed) {
        useAuthStore.setState({
          accessToken: refreshed.access,
          ...(refreshed.sessionId ? { sessionId: refreshed.sessionId } : {}),
        });
        original.headers.Authorization = `Bearer ${refreshed.access}`;
        return apiClient(original);
      }

      useAuthStore.getState().clearAuth();
    }

    return Promise.reject(error);
  }
);

/**
 * Called once on app load: tries to silently re-establish a session from
 * the httpOnly refresh cookie.
 *
 * FIX (post-login bounce): this function used to call clearAuth()
 * whenever the refresh failed, no matter what. That meant that in the
 * brief window right after a successful login — when status was
 * "authenticated" and a token existed in memory — a failing refresh
 * (transient network hiccup, cookie not yet fully applied, SameSite
 * edge case) would wipe the perfectly valid session and send the user
 * back to /login.
 *
 * Now: only clearAuth() if we have NO token at all. If we still hold
 * an access token in memory, keep the session alive; the 401
 * interceptor will retry refresh later if/when needed.
 */
export async function bootstrapAuth() {
  // Preserve existing state — don't blow away a valid session that was
  // just set by the login page's setAuth().
  const before = useAuthStore.getState();
  if (before.status === "authenticated" && before.accessToken) {
    return;
  }

  useAuthStore.getState().setStatus("checking");

  let refreshed: RefreshResult | null;
  try {
    refreshed = await getRefreshedToken();
  } catch {
    // Cold backend / timeout: keep the profile snapshot and show the
    // retry shell — never clearAuth() for a transient failure.
    if (!useAuthStore.getState().accessToken) {
      useAuthStore.getState().setStatus("unreachable");
    }
    return;
  }

  if (!refreshed) {
    // No token from refresh. Only clear if we truly have nothing.
    const current = useAuthStore.getState();
    if (!current.accessToken) {
      useAuthStore.getState().clearAuth();
    } else {
      // We have a token in memory; keep the session. The 401 interceptor
      // will retry refresh when it actually needs to.
      useAuthStore.getState().setStatus("authenticated");
    }
    return;
  }

  useAuthStore.setState({
    accessToken: refreshed.access,
    ...(refreshed.sessionId ? { sessionId: refreshed.sessionId } : {}),
  });

  try {
    // Profile ships with refresh now; /auth/me/ only as legacy fallback.
    const data = refreshed.user ?? (await apiClient.get("/auth/me/")).data;
    useAuthStore.getState().setAuth(refreshed.access, data, refreshed.sessionId);
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[auth] /auth/me/ failed after refresh:", err);
    }
    const st = (err as AxiosError)?.response?.status;
    if (st === 401 || st === 403) useAuthStore.getState().clearAuth();
    else useAuthStore.getState().setStatus("unreachable");
  }
}