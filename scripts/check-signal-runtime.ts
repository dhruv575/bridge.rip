// Run inside the production image with its default 64 MB /dev/shm:
// docker run --rm --entrypoint node IMAGE --import tsx scripts/check-signal-runtime.ts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { Signal } from "../server/signal.ts";
const dir = mkdtempSync("/dev/shm/signal-smoke-");
const signal = new Signal(dir, () => {});
try {
  const accounts = await signal.call("runtime-check", "listAccounts");
  assert.deepEqual(accounts, []);
  console.log("Signal JSON-RPC worker initialized with RAM-only temporary storage");
} finally {
  signal.close();
  rmSync(dir, { recursive: true, force: true });
}
