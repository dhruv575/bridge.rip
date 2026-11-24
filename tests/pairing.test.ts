import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.ts";
import { digest } from "../server/store.ts";

async function fixture(t: any) {
  const dir = mkdtempSync(join(tmpdir(), "pairing-"));
  const stopped: string[] = [];
  const { app, store } = await createApp({ allowLegacyStorageForTests: true, dir, signal: { close() {}, stop(id) { stopped.push(id); }, async call() { return []; } } });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  const id = store.addDevice();
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+10000000000", id);
  const token = store.issueSession(id);
  const generate = () => app.inject({ method: "POST", url: "/api/pairing", headers: { authorization: `Bearer ${token}` } });
  const redeem = (code: string) => app.inject({ method: "POST", url: "/api/pairing/redeem", payload: { code, consent: true } });
  return { app, store, id, token, stopped, generate, redeem };
}

test("pairing issues an independent session for the same account exactly once", async t => {
  const f = await fixture(t);
  const generated = await f.generate();
  assert.equal(generated.statusCode, 200);
  const { code } = generated.json();
  assert.match(code, /^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/);
  const stored = f.store.db.prepare("SELECT * FROM pairing_codes").get()!;
  assert.equal(stored.hash, digest(code.replaceAll("-", "")));
  const results = await Promise.all([f.redeem(code.toLowerCase()), f.redeem(code)]);
  assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 400]);
  const mobile = results.find(r => r.statusCode === 200)!.json().token;
  assert.notEqual(mobile, f.token);
  assert.equal(f.store.session(mobile)?.id, f.id);
  await f.app.inject({ method: "POST", url: "/api/logout", headers: { authorization: `Bearer ${f.token}` } });
  assert.equal(f.store.session(f.token), undefined);
  assert.equal(f.store.session(mobile)?.id, f.id);
  assert.deepEqual(f.stopped, []);
  await f.app.inject({ method: "POST", url: "/api/logout", headers: { authorization: `Bearer ${mobile}` } });
  assert.deepEqual(f.stopped, [f.id]);
});

test("expired, replaced, cancelled and signed-out codes cannot be redeemed", async t => {
  const f = await fixture(t);
  const first = (await f.generate()).json().code;
  const second = (await f.generate()).json().code;
  assert.equal((await f.redeem(first)).statusCode, 400);
  f.store.db.prepare("UPDATE pairing_codes SET expires=0").run();
  assert.equal((await f.redeem(second)).statusCode, 400);
  const third = (await f.generate()).json().code;
  await f.app.inject({ method: "DELETE", url: "/api/pairing", headers: { authorization: `Bearer ${f.token}` } });
  assert.equal((await f.redeem(third)).statusCode, 400);
  const fourth = (await f.generate()).json().code;
  await f.app.inject({ method: "POST", url: "/api/logout", headers: { authorization: `Bearer ${f.token}` } });
  assert.equal((await f.redeem(fourth)).statusCode, 400);
});

test("pairing requires a linked source, consent and allowed origin; guesses are rate limited", async t => {
  const f = await fixture(t);
  assert.equal((await f.app.inject({ method: "POST", url: "/api/pairing" })).statusCode, 401);
  f.store.db.prepare("UPDATE users SET account=NULL WHERE id=?").run(f.id);
  assert.equal((await f.generate()).statusCode, 409);
  assert.equal((await f.app.inject({ method: "POST", url: "/api/pairing/redeem", payload: { code: "AAAAAAAAAAAA" } })).statusCode, 400);
  assert.equal((await f.app.inject({ method: "POST", url: "/api/pairing/redeem", headers: { origin: "https://other.example" }, payload: { code: "AAAAAAAAAAAA", consent: true } })).statusCode, 403);
  for (let n = 0; n < 10; n++) await f.redeem("AAAAAAAAAAAA");
  assert.equal((await f.redeem("AAAAAAAAAAAA")).statusCode, 429);
});
