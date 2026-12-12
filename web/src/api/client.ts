/** An error the API answered with, e.g. 404 `repo_not_found`, or `unreachable` when it didn't answer. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Params = Record<string, string | number | boolean | undefined>;

export async function getJson<T>(path: string, params: Params = {}, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  const url = `/api${path}${query.size > 0 ? `?${query}` : ""}`;

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "unreachable", "The API isn't answering.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // Not the API's own error shape when the proxy in front of it answered, because the API is down.
    const { code, message } = body?.error ?? { code: "unreachable", message: "The API isn't answering." };
    throw new ApiError(response.status, code, message);
  }
  return body as T;
}
