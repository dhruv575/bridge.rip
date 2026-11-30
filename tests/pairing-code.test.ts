import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePairingCode, pairingQrPayload } from "../shared/pairingCode.ts";
import { makeSecret, wrapSecret, unwrapSecret } from "../shared/vaultCrypto.ts";

test("QR and paste preserve the transfer key without a network URL", () => {
  const transferKey = makeSecret();
  const value = `ABCD-1234-EF56.${transferKey}`;
  const payload = pairingQrPayload(value);
  assert.ok(payload.startsWith("bridge-pair:v1:"));
  const scanned = parsePairingCode(payload);
  assert.deepEqual(scanned, parsePairingCode(value));
  const secret = makeSecret();
  assert.equal(unwrapSecret(wrapSecret(secret, transferKey), scanned.transferKey), secret);
});

test("scanner rejects unrelated QR codes, unknown versions and malformed keys", () => {
  const code = `ABCD-1234-EF56.${makeSecret()}`;
  for (const invalid of ["https://bridge.rip/", `https://evil.example/${code}`, `bridge-pair:v2:${code}`, "sgnl://linkdevice?uuid=x", code + ".extra", code.slice(0, -2), ""]) {
    assert.throws(() => parsePairingCode(invalid));
  }
});
