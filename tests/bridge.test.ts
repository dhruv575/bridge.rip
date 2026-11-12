import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.ts";
import { ingest } from "../server/ingest.ts";

async function fixture(t: any) {
  const dir = mkdtempSync(join(tmpdir(), "cosign-bridge-"));
  let sends = 0;
  let member = true;
  let failSend = false;
  const signal = {
    close() {},
    async call(_user: string, method: string, params: any) {
      if (method === "listGroups")
        return [
          {
            id: "approved",
            name: "Cosign test",
            isMember: member,
            expirationTime: 60,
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
  const { app, store } = await createApp({ dir, signal });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const alice = store.addUser("alice", "correct horse battery staple", true),
    bob = store.addUser("bob", "different long password");
  store.db
    .prepare("UPDATE users SET account=? WHERE id=?")
    .run("+10000000001", alice);
  store.db
    .prepare("UPDATE users SET account=? WHERE id=?")
    .run("+10000000002", bob);
  store.db
    .prepare("INSERT INTO allowed_groups VALUES(?,?)")
    .run("approved", "Cosign test");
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
test("authentication, CSRF, and admin boundaries", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.app.inject("/api/me")).statusCode, 401);
  for (const url of ["/api/me?x=1", "/%61pi/me", "/api%2fme"])
    assert.notEqual((await f.app.inject(url)).statusCode, 200);
  assert.equal(
    (
      await f.app.inject({
        url: "/api/login",
        method: "POST",
        headers: { origin: "https://evil.example" },
        payload: { name: "alice", password: "correct horse battery staple" },
      })
    ).statusCode,
    403,
  );
  assert.equal((await f.request("/api/admin/groups", f.b)).statusCode, 403);
  const login = await f.app.inject({
    url: "/api/login",
    method: "POST",
    payload: { name: "alice", password: "correct horse battery staple" },
  });
  assert.equal(login.statusCode, 200);
  assert.match(login.headers["set-cookie"] as string, /HttpOnly/);
  assert.equal(login.json().token, undefined);
  await f.request("/api/logout", f.a, "POST", {});
  assert.equal((await f.request("/api/me")).statusCode, 401);
});
test("only allowlisted group text persists; tenant data stays isolated", async (t) => {
  const f = await fixture(t);
  ingest(f.store, f.alice, f.event());
  ingest(f.store, f.alice, f.event("private"));
  ingest(f.store, f.alice, {
    account: "+10000000001",
    envelope: { dataMessage: { message: "private DM", timestamp: Date.now() } },
  });
  ingest(
    f.store,
    f.alice,
    f.event("approved", { viewOnce: true, message: "secret" }),
  );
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
    (await f.request("/api/messages?group=private")).statusCode,
    403,
  );
  assert.equal(
    (
      await f.request("/api/messages", f.a, "POST", {
        group: "private",
        body: "forbidden",
        requestId: randomUUID(),
      })
    ).statusCode,
    403,
  );
  assert.equal(f.sends, 0);
});
test("duplicate events, expiry, remote delete and membership revocation", async (t) => {
  const f = await fixture(t);
  const e = f.event();
  ingest(f.store, f.alice, e);
  ingest(f.store, f.alice, e);
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    1,
  );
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
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    0,
  );
  ingest(f.store, f.alice, e);
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    0,
    "deleted message must not reappear on replay",
  );
  ingest(f.store, f.alice, f.event());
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
test("send idempotency and ambiguous delivery never resend automatically", async (t) => {
  const f = await fixture(t);
  const input = { group: "approved", body: "test", requestId: randomUUID() };
  assert.equal(
    (await f.request("/api/messages", f.a, "POST", input)).statusCode,
    200,
  );
  assert.equal(
    (await f.request("/api/messages", f.a, "POST", input)).statusCode,
    200,
  );
  assert.equal(f.sends, 1);
  assert.equal(
    (
      await f.request("/api/messages", f.a, "POST", {
        ...input,
        body: "changed",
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
test("removing an allowlisted group purges all user copies", async (t) => {
  const f = await fixture(t);
  ingest(f.store, f.alice, f.event());
  assert.equal(
    (
      await f.request("/api/admin/groups", f.a, "PUT", {
        id: "approved",
        enabled: false,
      })
    ).statusCode,
    200,
  );
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM messages").get()!.n,
    0,
  );
  assert.equal(
    (await f.request("/api/messages?group=approved")).statusCode,
    403,
  );
});
