import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, digest } from "../server/store.ts";
import { PushDelivery } from "../server/notifications.ts";

function fixture(
  t: any,
  transport: ConstructorParameters<typeof PushDelivery>[1],
) {
  const dir = mkdtempSync(join(tmpdir(), "bridge-push-"));
  const store = new Store(dir, true),
    delivery = new PushDelivery(store, transport);
  t.after(async () => {
    await delivery.close();
    store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const owner = store.addDevice(),
    token = store.issueSession(owner),
    hash = digest(token),
    push = "ExpoPushToken[test-device]";
  store.db
    .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
    .run(owner, "a", "A");
  store.db
    .prepare("INSERT INTO memberships VALUES(?,?,?)")
    .run(owner, "a", "A");
  store.db
    .prepare("INSERT INTO push_devices VALUES(?,?,1,?)")
    .run(push, hash, Date.now());
  function enqueue(id = "a".repeat(64)) {
    store.db
      .prepare("INSERT OR IGNORE INTO messages VALUES(?,?,?,?,?,?,0,NULL)")
      .run(id, owner, "a", "sender", "encrypted history fixture", Date.now());
    delivery.enqueue(owner, id, {
      envelope: {
        sourceName: "Alice",
        dataMessage: { message: "Private preview text" },
      },
    });
    return id;
  }
  return { store, delivery, enqueue, owner, hash, push };
}

test("push previews default on, duplicate events coalesce, receipts invalidate tokens", async (t) => {
  const calls: any[] = [];
  const f = fixture(t, async (path, body) => {
    calls.push({ path, body });
    return path === "send"
      ? { data: [{ status: "ok", id: "ticket" }] }
      : {
          data: {
            ticket: {
              status: "error",
              details: { error: "DeviceNotRegistered" },
            },
          },
        };
  });
  f.enqueue();
  f.enqueue();
  await Promise.all([f.delivery.flush(), f.delivery.flush()]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body[0].body, "Private preview text");
  assert.equal(calls[0].body[0].categoryId, "bridge-message");
  assert.equal(
    JSON.stringify(
      f.store.db.prepare("SELECT * FROM push_jobs").all(),
    ).includes("Private preview"),
    false,
  );
  f.store.db.prepare("UPDATE push_jobs SET next_attempt=0").run();
  await f.delivery.flush();
  assert.equal(calls[1].path, "getReceipts");
  assert.equal(
    f.store.db.prepare("SELECT COUNT(*) AS n FROM push_devices").get()!.n,
    0,
  );
});

test("private previews omit names and text; restart recovers references without plaintext", async (t) => {
  const calls: any[] = [];
  const transport = async (_path: string, body: unknown) => {
    calls.push(body);
    return { data: [{ status: "ok", id: "ticket" }] };
  };
  const f = fixture(t, transport);
  f.store.db.prepare("UPDATE push_devices SET previews=0").run();
  f.enqueue();
  await f.delivery.flush();
  assert.equal(calls[0][0].title, "Bridge");
  assert.equal(calls[0][0].body, "New message");
  f.store.db.prepare("UPDATE push_devices SET previews=1").run();
  f.enqueue("b".repeat(64));
  await f.delivery.close();
  const restarted = new PushDelivery(f.store, transport);
  await restarted.flush();
  await restarted.close();
  assert.equal(calls[1][0].body, "New message");
});

test("push delivery rechecks revoked sessions, membership, read state and expiry", async (t) => {
  let sends = 0;
  const f = fixture(t, async () => {
    sends++;
    return { data: [{ status: "ok", id: "ticket" }] };
  });
  const id = f.enqueue();
  f.store.db.prepare("DELETE FROM memberships").run();
  await f.delivery.flush();
  assert.equal(sends, 0);
  f.store.db
    .prepare("INSERT INTO memberships VALUES(?,?,?)")
    .run(f.owner, "a", "A");
  f.store.db
    .prepare("UPDATE push_jobs SET state='pending',next_attempt=0")
    .run();
  f.store.db
    .prepare("UPDATE messages SET expires=? WHERE id=?")
    .run(Date.now() - 1, id);
  await f.delivery.flush();
  assert.equal(sends, 0);
  f.store.db.prepare("UPDATE messages SET expires=NULL").run();
  f.store.db
    .prepare("INSERT INTO read_state VALUES(?,?,?)")
    .run(f.owner, "a", Date.now() + 1);
  f.store.db
    .prepare("UPDATE push_jobs SET state='pending',next_attempt=0")
    .run();
  await f.delivery.flush();
  assert.equal(sends, 0);
  f.store.db.prepare("DELETE FROM read_state").run();
  f.store.db.prepare("DELETE FROM sessions WHERE hash=?").run(f.hash);
  await f.delivery.flush();
  assert.equal(sends, 0);
  assert.equal(
    f.store.db.prepare("SELECT COUNT(*) AS n FROM push_jobs").get()!.n,
    0,
  );
});

test("temporary provider failure retains a bounded retry without duplicating the job", async (t) => {
  let calls = 0;
  const f = fixture(t, async () => {
    if (++calls === 1) throw Error("offline");
    return { data: [{ status: "ok", id: "ticket" }] };
  });
  f.enqueue();
  await f.delivery.flush();
  const row = f.store.db.prepare("SELECT * FROM push_jobs").get()!;
  assert.equal(row.attempts, 1);
  assert.equal(row.state, "pending");
  assert.ok(Number(row.next_attempt) > Date.now());
  await f.delivery.flush();
  assert.equal(calls, 1);
  f.store.db.prepare("UPDATE push_jobs SET next_attempt=0").run();
  await f.delivery.flush();
  assert.equal(calls, 2);
});

test("notification registration defaults previews on and cannot unregister another session", async (t) => {
  const { createApp } = await import("../server/app.ts");
  const dir = mkdtempSync(join(tmpdir(), "bridge-push-routes-"));
  const { app, store } = await createApp({
    dir,
    allowLegacyStorageForTests: true,
    signal: {
      close() {},
      async call() {
        return [];
      },
    },
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const owner = store.addDevice(),
    other = store.addDevice();
  const token = store.issueSession(owner),
    otherToken = store.issueSession(other);
  const push = "ExpoPushToken[route-device]";
  const invoke = (
    method: "POST" | "DELETE",
    credential: string,
    body: unknown,
  ) =>
    app.inject({
      method,
      url: "/api/notifications/device",
      headers: { authorization: "Bearer " + credential },
      payload: body as any,
    });
  assert.equal(
    (await invoke("POST", "wrong", { token: push })).statusCode,
    401,
  );
  const registered = await invoke("POST", token, { token: push });
  assert.equal(registered.statusCode, 200);
  assert.equal(registered.json().previews, true);
  assert.equal(
    (await invoke("DELETE", otherToken, { token: push })).statusCode,
    200,
  );
  assert.ok(
    store.db.prepare("SELECT 1 FROM push_devices WHERE token=?").get(push),
  );
  assert.equal(
    (await invoke("POST", token, { token: push, previews: false })).json()
      .previews,
    false,
  );
  await invoke("DELETE", token, { token: push });
  assert.equal(
    store.db.prepare("SELECT 1 FROM push_devices WHERE token=?").get(push),
    undefined,
  );
});
