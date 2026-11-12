import { Signal } from "../server/signal.ts";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";
import QRCode from "qrcode";
const dir = resolve(".data/runtime-smoke");
mkdirSync(dir, { recursive: true });
const signal = new Signal(dir, () => {});
try {
  const user = randomUUID();
  const accounts = await signal.call(user, "listAccounts");
  if (!Array.isArray(accounts) || accounts.length !== 0)
    throw new Error("Unexpected account state");
  console.log(
    "PASS: actual signal-cli process starts and JSON-RPC listAccounts responds",
  );
  const link = await signal.call(user, "startLink", {}, 60000);
  if (!link.deviceLinkUri?.startsWith("sgnl://"))
    throw new Error("No provisioning URI");
  await QRCode.toFile(resolve(dir, "provisioning.png"), link.deviceLinkUri);
  writeFileSync(
    resolve(dir, "result.json"),
    JSON.stringify({
      checkedAt: new Date().toISOString(),
      signalVersion: "0.14.10",
      checks: ["process-start", "json-rpc", "signal-network-provisioning"],
      linked: false,
    }),
  );
  console.log(
    "PASS: Signal service returns a real provisioning URI. No account linked or messages sent.",
  );
} finally {
  signal.close();
}
