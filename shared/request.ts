// Bound the entire JSON response, including a server that sends headers then stalls.
export async function fetchWithDeadline(
  url: string,
  init: RequestInit = {},
  timeout = 20_000,
): Promise<Response> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener("abort", abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        Error("Connection timed out. Check your connection and try again."),
      );
      controller.abort();
    }, timeout);
  });
  try {
    return await Promise.race([
      deadline,
      (async () => {
        const response = await fetch(url, {
          ...init,
          signal: controller.signal,
        });
        const body = await response.text();
        return new Response(response.status === 204 ? null : body, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        });
      })(),
    ]);
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}
