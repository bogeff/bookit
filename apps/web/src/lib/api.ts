// All API calls from the browser go through the Next.js rewrite proxy on
// localhost:3000 — see apps/web/next.config.js. Never call the Express
// backend (port 4000) directly from client code.
interface RequestOptions extends RequestInit {
  token?: string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { token, ...rest } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(rest.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...rest, headers });
  const json = await res.json();

  if (!res.ok || !json.success) {
    throw new ApiError(
      json.error?.message ?? "Request failed",
      json.error?.code ?? "UNKNOWN",
      res.status
    );
  }

  return json.data as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}
