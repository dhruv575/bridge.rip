/** Only retry reads. Authentication, permission and validation failures are final. */
export function isTransientReadError(error: unknown) {
  const status = (error as { status?: number })?.status;
  return !status || status === 408 || status === 429 || status >= 500;
}
export async function recoverRead<T>(
  read: () => Promise<T>,
  active = () => true,
  wait: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
) {
  for (let attempt = 0; ; attempt++) {
    if (!active()) throw new Error("Read cancelled");
    try {
      return await read();
    } catch (error) {
      if (attempt >= 1 || !active() || !isTransientReadError(error))
        throw error;
      await wait(800);
    }
  }
}
