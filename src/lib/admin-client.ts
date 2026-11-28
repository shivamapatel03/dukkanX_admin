export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  roleSlug: string;
  roleName: string;
  permissions: string[];
  mfaEnabled: boolean;
  emailOtpEnabled: boolean;
}

export class ClientApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptSessionRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch("/api/admin/auth/refresh", {
      method: "POST",
      credentials: "include",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { skipAutoRedirect?: boolean } = {}
): Promise<T> {
  const { skipAutoRedirect, ...fetchOpts } = options;

  const exec = () =>
    fetch(path, {
      ...fetchOpts,
      credentials: "include",
      headers: {
        ...(fetchOpts.body && !(fetchOpts.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(fetchOpts.headers || {}),
      },
    });

  let response = await exec();

  if (response.status === 401 && !path.includes("/api/admin/auth/")) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      response = await exec();
    } else if (!skipAutoRedirect && typeof window !== "undefined") {
      window.location.href = "/login";
      throw new ClientApiError(401, "UNAUTHORIZED", "Session expired");
    }
  }

  const json = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !json.success) {
    throw new ClientApiError(
      response.status,
      json.error?.code || "REQUEST_FAILED",
      json.error?.message || `Request failed with status ${response.status}`
    );
  }

  return json.data as T;
}
