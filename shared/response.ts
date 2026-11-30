export async function decodeResponse<T = any>(response: Response): Promise<T> {
  const text = await response.text();
  let result: any;
  try {
    result = text ? JSON.parse(text) : undefined;
  } catch {
    /* Proxies can return text or HTML. */
  }
  if (!response.ok) {
    const message =
      typeof result?.error === "string"
        ? result.error
        : [502, 503, 504].includes(response.status)
          ? "Bridge is temporarily reconnecting to the server. Please try again shortly."
          : response.status === 413
            ? "This file is too large to upload."
            : response.status === 429
              ? "Too many requests. Please wait a moment and try again."
              : `Request failed (${response.status}). Please try again.`;
    throw Object.assign(new Error(message), { status: response.status });
  }
  if (response.status === 204) return undefined as T;
  if (result === undefined)
    throw new Error(
      "The server returned an unexpected response. Please try again shortly.",
    );
  return result as T;
}
