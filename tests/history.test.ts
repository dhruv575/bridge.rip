import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createApp } from "../server/app.ts";
import { convertDesktopMessage } from "../scripts/desktop-history.ts";

test("history is account-scoped, idempotent, paginated without timestamp gaps, and profiles remain private", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "bridge-history-"));
  const avatar = (
    await sharp({
      create: { width: 12, height: 12, channels: 3, background: "#555" },
    })
      .png()
      .toBuffer()
  ).toString("base64");
  let profileReady = false;
  const { app, store } = await createApp({ allowLegacyStorageForTests: true,
    dir,
    signal: {
      close() {},
      async call(_u, method) {
        if (method === "listGroups")
          return [{ id: "group", name: "Bridge", isMember: true }];
        if (method === "listContacts") {
          profileReady = true;
          return [0, 1, 2].map((i) => ({
            uuid: "sender" + i,
            name: "Alice Example",
          }));
        }
        if (method === "getAvatar") {
          if (!profileReady) throw Error("Avatar skipped at initial link");
          return { data: avatar };
        }
        return {};
      },
    },
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const user = store.addDevice();
  store.db
    .prepare("UPDATE users SET account=? WHERE id=?")
    .run("+10000000001", user);
  store.db
    .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
    .run(user, "group", "Bridge");
  const token = store.issueSession(user),
    other = store.issueSession(store.addDevice());
  const request = (url: string, payload?: unknown, auth = token) =>
    app.inject({
      method: payload ? "POST" : "GET",
      url,
      payload: payload as any,
      headers: { authorization: "Bearer " + auth },
    });
  const timestamp = Date.now() - 10000;
  const messages = Array.from({ length: 205 }, (_, i) => ({
    group: "group",
    sender: "sender" + (i % 3),
    senderName: "Alice",
    body: "Message " + i,
    timestamp: timestamp + Math.floor(i / 3),
    outgoing: false,
  }));
  const batch = (ms: any[], account = "+10000000001") => ({
    account,
    messages: ms,
  });
  assert.equal(
    (
      await request(
        "/api/history",
        batch(messages.slice(0, 100), "+10000000002"),
      )
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await request(
        "/api/history",
        batch([{ ...messages[0], group: "unselected" }]),
      )
    ).statusCode,
    403,
  );
  for (let i = 0; i < messages.length; i += 100)
    assert.equal(
      (await request("/api/history", batch(messages.slice(i, i + 100))))
        .statusCode,
      200,
    );
  await request("/api/history", batch(messages.slice(0, 100)));
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM messages").get()?.n,
    205,
  );
  const latest = (await request("/api/messages?group=group")).json();
  assert.equal(latest.length, 200);
  assert.equal(latest[0].senderName, "Alice");
  const older = (
    await request(
      "/api/messages?group=group&before=" +
        latest[0].timestamp +
        "&beforeId=" +
        latest[0].id,
    )
  ).json();
  assert.equal(older.length, 5);
  assert.equal(new Set([...older, ...latest].map((m) => m.id)).size, 205);
  assert.equal(
    (await request("/api/messages?group=group&since=" + timestamp)).json()
      .length,
    205,
  );
  assert.equal(
    (await request(latest[0].senderAvatar)).headers["content-type"],
    "image/webp",
  );
  assert.equal(
    (await request(latest[0].senderAvatar, undefined, other)).statusCode,
    404,
  );
  store.db.prepare("INSERT INTO deleted_messages VALUES(?)").run(latest[0].id);
  store.db.prepare("DELETE FROM messages WHERE id=?").run(latest[0].id);
  for (let i = 0; i < messages.length; i += 100)
    await request("/api/history", batch(messages.slice(i, i + 100)));
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM messages").get()?.n,
    204,
  );
  store.db.prepare("DELETE FROM selected_groups WHERE user_id=?").run(user);
  assert.equal((await request(latest[1].senderAvatar)).statusCode, 404);
});

test("desktop history omits expired, erased, deleted, view-once and nonmessage events", () => {
  const m = {
    type: "incoming",
    sourceServiceId: "sender",
    sent_at: Date.now(),
    body: "Hello",
  };
  assert.equal(
    convertDesktopMessage(m, "group", "+1000", "Alice")?.senderName,
    "Alice",
  );
  for (const extra of [
    { isViewOnce: true },
    { isErased: 1 },
    { deletedForEveryone: true },
    { type: "group-v2-change" },
    { sent_at: 1, expireTimer: 60 },
    { expires_at: 1 },
  ])
    assert.equal(
      convertDesktopMessage({ ...m, ...extra }, "group", "+1000"),
      undefined,
    );
  assert.equal(
    convertDesktopMessage({ ...m, type: "outgoing" }, "group", "+1000")?.sender,
    "+1000",
  );
});

test("desktop link previews respect import limits without truncating message bodies", () => {
  const m = convertDesktopMessage(
    {
      type: "incoming",
      sourceServiceId: "sender",
      sent_at: Date.now(),
      body: "Original message",
      preview: [
        {
          url: "https://example.com",
          title: "t".repeat(900),
          description: "d".repeat(3000),
        },
      ],
    },
    "group",
    "+1000",
  )!;
  assert.equal(m.body, "Original message");
  assert.equal(m.previews[0].title.length, 500);
  assert.equal(m.previews[0].description.length, 2000);
});
