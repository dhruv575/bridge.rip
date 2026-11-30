import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.ts";
import { ingest } from "../server/ingest.ts";
async function fixture(t: any) {
  const dir = mkdtempSync(join(tmpdir(), "bridge-"));
  let sends = 0,
    member = true,
    failSend = false;
  const signal = {
    close() {},
    async call(_u: string, method: string) {
      if (method === "listGroups")
        return [
          {
            id: "approved",
            name: "Cosign test",
            isMember: member,
            messageExpirationTime: 60,
          },
          { id: "private", name: "Personal group", isMember: true },
        ];
      if (method === "send") {
        sends++;
        if (failSend) throw new Error("timeout");
        return { timestamp: Date.now() };
      }
      return {};
    },
  };
  const { app, store } = await createApp({ allowLegacyStorageForTests: true, dir, signal });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const alice = store.addDevice(),
    bob = store.addDevice();
  for (const [id, account] of [
    [alice, "+10000000001"],
    [bob, "+10000000002"],
  ]) {
    store.db.prepare("UPDATE users SET account=? WHERE id=?").run(account, id);
    store.db
      .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
      .run(id, "approved", "Cosign test");
  }
  const a = store.issueSession(alice),
    b = store.issueSession(bob);
  const request = (
    url: string,
    token = a,
    method: any = "GET",
    payload?: any,
  ) =>
    app.inject({
      url,
      method,
      headers: { authorization: "Bearer " + token },
      payload,
    });
  await request("/api/groups");
  await request("/api/groups", b);
  const event = (group = "approved", overrides: any = {}) => ({
    account: "+10000000001",
    envelope: {
      sourceUuid: "sender-a",
      timestamp: Date.now(),
      dataMessage: {
        timestamp: Date.now(),
        message: "hello",
        groupInfo: { groupId: group },
        ...overrides,
      },
    },
  });
  return {
    app,
    store,
    alice,
    bob,
    a,
    b,
    request,
    event,
    get sends() {
      return sends;
    },
    leave() {
      member = false;
    },
    fail() {
      failSend = true;
    },
  };
}
test("passwordless sessions require consent, protect cookies and reject cross-origin requests", async (t) => {
  const f = await fixture(t);
  for (const url of ["/api/me", "/api/me?x=1", "/%61pi/me", "/api%2fme"])
    assert.notEqual((await f.app.inject(url)).statusCode, 200);
  assert.equal(
    (await f.app.inject({ url: "/api/session", method: "POST", payload: {} }))
      .statusCode,
    400,
  );
  assert.equal(
    (
      await f.app.inject({
        url: "/api/session",
        method: "POST",
        headers: { origin: "https://evil.example" },
        payload: { consent: true },
      })
    ).statusCode,
    403,
  );
  const session = await f.app.inject({
    url: "/api/session",
    method: "POST",
    payload: { consent: true },
  });
  assert.equal(session.statusCode, 200);
  assert.equal(session.json().token, undefined);
  assert.match(session.headers["set-cookie"] as string, /HttpOnly/);
  assert.match(session.headers["set-cookie"] as string, /SameSite=Strict/i);
  const native = await f.app.inject({
    url: "/api/session",
    method: "POST",
    payload: { consent: true, native: true },
  });
  assert.ok(native.json().token);
  assert.deepEqual(
    (await f.request("/api/groups", native.json().token)).json(),
    [],
  );
  assert.notEqual(
    (
      await f.app.inject({
        url: "/api/login",
        method: "POST",
        payload: { name: "anything", password: "anything" },
      })
    ).statusCode,
    200,
  );
  await f.request("/api/logout", f.a, "POST", {});
  assert.equal((await f.request("/api/me")).statusCode, 401);
});
test("group selections and removal are private to each session owner", async (t) => {
  const f = await fixture(t);
  ingest(f.store, f.alice, f.event());
  ingest(f.store, f.bob, { ...f.event(), account: "+10000000002" });
  assert.equal(
    (await f.request("/api/groups", f.a, "PUT", { ids: [] })).statusCode,
    200,
  );
  assert.equal(
    (await f.request("/api/messages?group=approved")).statusCode,
    403,
  );
  assert.equal(
    (await f.request("/api/messages?group=approved", f.b)).json().length,
    1,
  );
  assert.equal(
    (await f.request("/api/groups", f.a, "PUT", { ids: ["not-a-member"] }))
      .statusCode,
    403,
  );
  assert.equal(
    (await f.request("/api/groups", f.a, "PUT", { ids: ["private"] }))
      .statusCode,
    200,
  );
  assert.deepEqual(
    (await f.request("/api/groups", f.b)).json().map((x: any) => x.id),
    ["approved"],
  );
});
test("unselected groups, direct messages, wrong-account events and view-once content never persist", async (t) => {
  const f = await fixture(t);
  ingest(f.store, f.alice, f.event());
  ingest(f.store, f.alice, f.event("private"));
  ingest(f.store, f.alice, {
    account: "+10000000001",
    envelope: { dataMessage: { message: "DM", timestamp: Date.now() } },
  });
  ingest(f.store, f.alice, f.event("approved", { viewOnce: true }));
  ingest(f.store, f.bob, f.event());
  assert.equal(
    (await f.request("/api/messages?group=approved")).json().length,
    1,
  );
  assert.equal(
    (await f.request("/api/messages?group=approved", f.b)).json().length,
    0,
  );
  assert.equal(
    (
      await f.request("/api/messages", f.a, "POST", {
        group: "private",
        body: "no",
        requestId: randomUUID(),
      })
    ).statusCode,
    403,
  );
  assert.equal(f.sends, 0);
});
test("duplicate, expired, deleted and membership-revoked messages stay unavailable", async (t) => {
  const f = await fixture(t),
    e = f.event();
  ingest(f.store, f.alice, e);
  ingest(f.store, f.alice, e);
  ingest(
    f.store,
    f.alice,
    f.event("approved", { timestamp: Date.now() - 10000, expiresInSeconds: 1 }),
  );
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    1,
  );
  ingest(
    f.store,
    f.alice,
    f.event("approved", {
      message: null,
      remoteDelete: { timestamp: e.envelope.dataMessage.timestamp },
    }),
  );
  ingest(f.store, f.alice, e);
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    0,
  );
  ingest(f.store, f.alice, f.event("approved", { timestamp: Date.now() + 1 }));
  f.leave();
  assert.equal(
    (await f.request("/api/messages?group=approved")).statusCode,
    403,
  );
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    0,
  );
});
test("idempotent send and ambiguous delivery never resend automatically", async (t) => {
  const f = await fixture(t),
    input = { group: "approved", body: "test", requestId: randomUUID() };
  const sent=await f.request("/api/messages",f.a,"POST",input);
  assert.equal(sent.statusCode,200);
  assert.equal(sent.json().message.body,"test");
  const repeated=await f.request("/api/messages",f.a,"POST",input);
  assert.equal(repeated.json().message.id,sent.json().message.id);
  const receipt=(await f.request("/api/messages/status?group=approved&requestId="+input.requestId)).json();
  assert.equal(receipt.state,"sent");assert.equal(receipt.message.id,sent.json().message.id);
  assert.equal(
    (await f.request("/api/messages", f.a, "POST", input)).statusCode,
    200,
  );
  assert.equal(f.sends, 1);
  assert.equal(
    (
      await f.request("/api/messages", f.a, "POST", {
        ...input,
        body: "different",
      })
    ).statusCode,
    409,
  );
  f.fail();
  const failed = { ...input, requestId: randomUUID() };
  assert.equal(
    (await f.request("/api/messages", f.a, "POST", failed)).statusCode,
    503,
  );
  assert.equal(
    (await f.request("/api/messages", f.a, "POST", failed)).statusCode,
    409,
  );
  assert.equal(f.sends, 2);
});

test("Signal discovery tolerates null group titles and honors actual expiration field", async (t) => {
  const f = await fixture(t);
  const { parseGroups } = await import("../server/groups.ts");
  const groups = parseGroups([
    {
      id: "ready",
      name: "Cosign",
      isMember: true,
      isBlocked: false,
      messageExpirationTime: 60,
    },
    {
      id: "syncing",
      name: null,
      isMember: true,
      isBlocked: false,
      messageExpirationTime: 0,
    },
    { id: "old", isMember: false, isTerminated: true },
  ]);
  assert.equal(groups.length, 3);
  assert.equal(groups[1].name, "Unnamed Signal group");
  assert.equal(groups[0].messageExpirationTime, 60);
  assert.throws(
    () => parseGroups([{ id: "private-id", name: "private-title" }]),
    /unexpected format/,
  );
  const before = Date.now();
  await f.request("/api/messages", f.a, "POST", {
    group: "approved",
    body: "expires",
    requestId: randomUUID(),
  });
  const rows = (await f.request("/api/messages?group=approved")).json();
  assert.ok(
    rows[0].expires >= before + 60000 && rows[0].expires <= Date.now() + 60000,
  );
});

test("custom domain and legacy origin allowlist stays exact", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coslack-domain-"));
  const { app } = await createApp({ allowLegacyStorageForTests: true,dir,origin:"https://coslack.co",additionalOrigins:["https://bridge-production-66be6215.up.railway.app"],signal:{close(){},async call(){return {};}}});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  for (const origin of ["https://coslack.co","https://bridge-production-66be6215.up.railway.app"]) {
    assert.equal((await app.inject({url:"/api/health",headers:{origin}})).statusCode,200);
  }
  for (const origin of ["https://coslack.co.evil.test","https://evil.test","null","http://coslack.co"]) {
    assert.equal((await app.inject({url:"/api/health",headers:{origin}})).statusCode,403);
  }
});
