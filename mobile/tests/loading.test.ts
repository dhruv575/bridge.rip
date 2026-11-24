import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWithDeadline } from "../request";
import { loadSessionSnapshot } from "../sessionBootstrap";

test("first linked snapshot waits for conversations before becoming ready", async () => {
  let release!: (groups: unknown[]) => void;
  const groups = new Promise<unknown[]>((r) => (release = r));
  let published = false;
  const pending = loadSessionSnapshot(async (path) =>
    path === "/me" ? { linked: true, vaultLocked: false } : groups,
  ).then((x) => {
    published = true;
    return x;
  });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(published, false);
  release([{ id: "channel" }]);
  const result = await pending;
  assert.equal(result.groups?.length, 1);
});
test("failed groups do not publish an empty first-login snapshot", async () => {
  await assert.rejects(
    loadSessionSnapshot(async (path) => {
      if (path === "/me") return { linked: true, vaultLocked: false };
      throw Error("offline");
    }),
    /offline/,
  );
  let calls = 0;
  const result = await loadSessionSnapshot(async () => {
    calls++;
    return { linked: true, vaultLocked: true };
  });
  assert.equal(result.groups, null);
  assert.equal(calls, 1);
});
test("network timeout includes a stalled response body and aborts the request", async (t) => {
  let aborted = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      init.signal?.addEventListener("abort", () => (aborted = true));
      return {
        text: () => new Promise(() => {}),
        status: 200,
        headers: new Headers(),
      };
    },
  );
  await assert.rejects(
    fetchWithDeadline("https://bridge.invalid", {}, 15),
    /timed out/,
  );
  assert.equal(aborted, true);
});
test("deadline wrapper preserves HTTP status and JSON errors", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(JSON.stringify({ error: "slow down" }), {
        status: 429,
        headers: { "retry-after": "6" },
      }),
  );
  const response = await fetchWithDeadline("https://bridge.invalid");
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "6");
  assert.deepEqual(await response.json(), { error: "slow down" });
});
