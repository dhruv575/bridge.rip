import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import sharp from "sharp";
import { createApp } from "../server/app.ts";
import {
  receiveMedia,
  attachmentPath,
  normalizePhoto,
} from "../server/media.ts";

test("photos are private, sanitized, deleted with messages, and unselected/view-once downloads are purged", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "bridge-media-"));
  const png = await sharp({
    create: { width: 30, height: 20, channels: 3, background: "#4682b4" },
  })
    .png()
    .toBuffer();
  let avatarReady = false;
  const { app, store } = await createApp({ allowLegacyStorageForTests: true,
    dir,
    signal: {
      close() {},
      async call(_u, m, params) {
        if (m === "listGroups" && params?.groupId) avatarReady = true;
        if (m === "listGroups")
          return [{ id: "group", name: "Test", isMember: true }];
        if (m === "getAvatar" && !avatarReady)
          throw new Error("Avatar not synced");
        if (m === "getAvatar") return { data: png.toString("base64") };
        return {};
      },
    },
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const user = store.addDevice(),
    other = store.addDevice(),
    token = store.issueSession(user),
    otherToken = store.issueSession(other);
  store.db
    .prepare("UPDATE users SET account=? WHERE id=?")
    .run("+10000000001", user);
  store.db
    .prepare("INSERT INTO selected_groups VALUES(?,?,?)")
    .run(user, "group", "Test");
  const get = (url: string, credential = token) =>
    app.inject({ url, headers: { authorization: "Bearer " + credential } });
  await get("/api/groups");
  let timestamp = Date.now();
  const event = (overrides: any = {}) => ({
    account: "+10000000001",
    envelope: {
      sourceUuid: "sender",
      dataMessage: {
        timestamp: timestamp++,
        groupInfo: { groupId: "group" },
        message: null,
        attachments: [
          { id: "photo.png", contentType: "image/png", size: png.length },
        ],
        ...overrides,
      },
    },
  });
  const file = attachmentPath(dir, user, "photo.png")!;
  mkdirSync(dirname(file), { recursive: true });
  const receive = async (e: any) => {
    writeFileSync(file, png);
    await receiveMedia(store, user, e);
    assert.equal(existsSync(file), false);
  };
  await receive(event());
  const messages = (await get("/api/messages?group=group")).json();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].photos.length, 1);
  const url = messages[0].photos[0].url;
  const thumbnail=await get(messages[0].photos[0].thumbnailUrl);
  assert.equal(thumbnail.statusCode,200);
  assert.equal((await get(messages[0].photos[0].thumbnailUrl,otherToken)).statusCode,404);
  const original=await get(messages[0].photos[0].originalUrl);
  assert.deepEqual(original.rawPayload,png);
  const response = await get(url);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "image/webp");
  assert.equal(response.headers["cache-control"], "no-store");
  assert.equal((await sharp(response.rawPayload).metadata()).width, 30);
  assert.equal((await get(url, otherToken)).statusCode, 404);
  assert.equal((await app.inject({ url })).statusCode, 401);
  assert.equal((await get("/api/groups/avatar?group=group")).statusCode, 200);
  assert.equal(
    (await get("/api/groups/avatar?group=not-joined")).statusCode,
    403,
  );
  for (const change of [
    { viewOnce: true },
    { groupInfo: { groupId: "private" } },
    { groupInfo: undefined },
    { expiresInSeconds: 1, timestamp: Date.now() - 10000 },
  ])
    await receive(event(change));
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM photos").get()?.n,
    1,
  );
  await receiveMedia(
    store,
    user,
    event({
      remoteDelete: { timestamp: messages[0].timestamp },
      attachments: [],
    }),
  );
  assert.equal((await get(url)).statusCode, 404);
  assert.equal((await get(messages[0].photos[0].thumbnailUrl)).statusCode,404);
  assert.equal(store.db.prepare("SELECT COUNT(*) n FROM photo_thumbnails").get()!.n,0);
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM photos").get()?.n,
    0,
  );
  await receive(event());
  const next = (await get("/api/messages?group=group")).json()[0];
  store.db
    .prepare("UPDATE messages SET expires=? WHERE id=?")
    .run(Date.now() - 1, next.id);
  assert.equal((await get(next.photos[0].url)).statusCode, 404);
  await receive(event());
  await app.inject({
    url: "/api/groups",
    method: "PUT",
    headers: { authorization: "Bearer " + token },
    payload: { ids: [] },
  });
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM photos").get()?.n,
    0,
  );
  assert.equal(attachmentPath(dir, user, "../../secret"), null);
  assert.ok(attachmentPath(dir, user, "photo.图片"));
  await assert.rejects(() =>
    normalizePhoto(Buffer.from('<svg onload="alert(1)"/>')),
  );
});

test("attachment previews are bounded while originals are retained separately",async()=>{
 const original=await sharp({create:{width:2400,height:1600,channels:3,background:"#268acf"}}).png().toBuffer();
 const preview=await normalizePhoto(original,640,68);
 assert.equal(preview.width,640);assert.ok(preview.height<=640);assert.ok(preview.data.length<original.length);
 assert.equal((await sharp(original).metadata()).width,2400);
});
