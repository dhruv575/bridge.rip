import sharp from "sharp";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.ts";
import { receiveMedia, attachmentPath } from "../server/media.ts";
import { ingest } from "../server/ingest.ts";
test("eligible DMs, native mentions, private file delivery and channel revocation", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "bridge-rich-"));
  let sent: any;
  const { app, store } = await createApp({ allowLegacyStorageForTests: true,
    dir,
    signal: {
      close() {},
      async call(_u, method, params) {
        if (method === "listGroups")
          return [
            {
              id: "one",
              name: "One",
              isMember: true,
              members: [{ uuid: "peer", number: "+1222" }],
            },
            {
              id: "two",
              name: "Two",
              isMember: true,
              members: [{ uuid: "peer", number: "+1222" }],
            },
          ];
        if (method === "listContacts")
          return [{ uuid: "peer", name: "Peer", isBlocked: false }];
        if (method === "send") {
          sent = params;
          return { timestamp: Date.now() };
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
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+1111", user);
  const token = store.issueSession(user);
  const request = (
    url: string,
    method: any = "GET",
    payload?: any,
    headers: any = {},
  ) =>
    app.inject({
      url,
      method,
      payload,
      headers: { authorization: "Bearer " + token, ...headers },
    });
  await request("/api/groups", "PUT", { ids: ["one", "two"] });
  const dm = (peer: string) => ({
    account: "+1111",
    envelope: {
      sourceUuid: peer,
      dataMessage: { message: "Private hello", timestamp: Date.now() },
    },
  });
  assert.ok(ingest(store, user, dm("peer")));
  assert.equal(ingest(store, user, dm("outsider")), undefined);
  assert.ok(
    (await request("/api/groups")).json().some((g: any) => g.id === "dm:peer"),
  );
  assert.equal((await request("/api/messages?group=dm:peer")).json().length, 1);
  const incomingFile = attachmentPath(dir, user, "document.txt")!;
  mkdirSync(join(dir, "signal", user, "attachments"), { recursive: true });
  writeFileSync(incomingFile, "Received document");
  await receiveMedia(store, user, {
    account: "+1111",
    envelope: {
      sourceUuid: "peer",
      dataMessage: {
        timestamp: Date.now() + 1,
        message: "Hi \uFFFC",
        mentions: [{ start: 3, length: 1, uuid: "peer" }],
        attachments: [
          {
            id: "document.txt",
            filename: "report.txt",
            contentType: "text/plain",
          },
        ],
      },
    },
  });
  assert.equal(existsSync(incomingFile), false);
  const received = (await request("/api/messages?group=dm:peer"))
    .json()
    .find((m: any) => m.files?.length);
  assert.equal(received.files[0].name, "report.txt");
  assert.equal(received.mentions[0].recipient, "peer");
  assert.equal(
    (await request(received.files[0].url)).body,
    "Received document",
  );
  const previewFile = attachmentPath(dir, user, "preview.png")!;
  writeFileSync(
    previewFile,
    await sharp({
      create: { width: 2, height: 2, channels: 3, background: "#246" },
    })
      .png()
      .toBuffer(),
  );
  const previewEvent = {
    account: "+1111",
    envelope: {
      sourceUuid: "peer",
      dataMessage: {
        timestamp: Date.now() + 2,
        message: "https://example.com",
        previews: [
          {
            url: "https://example.com",
            title: "Native preview",
            image: { id: "preview.png", contentType: "image/png" },
          },
        ],
      },
    },
  };
  await receiveMedia(store, user, previewEvent);
  await receiveMedia(store, user, previewEvent);
  const previewMessage = (await request("/api/messages?group=dm:peer"))
    .json()
    .find((m: any) => m.previews?.length);
  assert.ok(previewMessage.previews[0].image);
  assert.equal(previewMessage.photos.length, 0);
  assert.equal(
    (await request(previewMessage.previews[0].image)).statusCode,
    200,
  );
  const upload = await request(
    "/api/uploads?group=one",
    "POST",
    Buffer.from("<script>test</script>"),
    { "content-type": "application/octet-stream", "x-file-name": "notes.html" },
  );
  assert.equal(upload.statusCode, 200, upload.body);
  const input = {
    group: "one",
    body: "Hi @Peer https://example.com",
    mentions: [{ start: 3, length: 5, recipient: "peer" }],
    preview: { url: "https://example.com", title: "Example" },
    uploads: [upload.json().id],
    requestId: randomUUID(),
  };
  assert.equal(
    (await request("/api/messages", "POST", { ...input, group: "two" }))
      .statusCode,
    400,
  );
  const delivered = await request("/api/messages", "POST", input);
  assert.equal(delivered.statusCode, 200, delivered.body);
  assert.deepEqual(sent.mentions, ["3:5:peer"]);
  assert.match(
    sent.attachments[0],
    /^data:application\/octet-stream;filename=notes.html;base64,/,
  );
  assert.equal(sent.previewUrl, "https://example.com");
  assert.equal((await request("/api/messages", "POST", input)).statusCode, 200);
  const messages = (await request("/api/messages?group=one")).json();
  assert.equal(messages[0].mentions[0].recipient, "peer");
  assert.equal(messages[0].files[0].name, "notes.html");
  const url = messages[0].files[0].url;
  const file = await request(url + "?inline=1");
  assert.equal(file.body, "<script>test</script>");
  assert.match(String(file.headers["content-disposition"]), /^attachment/);
  assert.equal(file.headers["content-type"], "application/octet-stream");
  const other = store.issueSession(store.addDevice());
  assert.equal(
    (await request(url, "GET", undefined, { authorization: "Bearer " + other }))
      .statusCode,
    404,
  );
  const binary = Buffer.alloc(65536, 37);
  const binaryUpload = await request("/api/uploads?group=two", "POST", binary, {
    "content-type": "application/octet-stream",
    "x-file-name": "data.bin",
  });
  assert.equal(binaryUpload.statusCode, 200);
  const fileOnly = await request("/api/messages", "POST", {
    group: "two",
    uploads: [binaryUpload.json().id],
    requestId: randomUUID(),
  });
  assert.equal(fileOnly.statusCode, 200);
  assert.equal(sent.message, "");
  const fileOnlyMessages = (await request("/api/messages?group=two")).json();
  assert.equal(fileOnlyMessages[0].body, "");
  assert.deepEqual(
    (await request(fileOnlyMessages[0].files[0].url)).rawPayload,
    binary,
  );
  const oversized = await request(
    "/api/uploads?group=two",
    "POST",
    Buffer.alloc(25 * 1024 * 1024 + 1),
    { "content-type": "application/octet-stream" },
  );
  assert.equal(oversized.statusCode, 413);
  await request("/api/groups", "PUT", { ids: ["two"] });
  assert.equal((await request(url)).statusCode, 404);
  assert.equal((await request("/api/messages?group=dm:peer")).statusCode, 200);
  await request("/api/groups", "PUT", { ids: [] });
  assert.equal((await request("/api/messages?group=dm:peer")).statusCode, 403);
  assert.equal(store.db.prepare("SELECT count(*) n FROM files").get()!.n, 0);
});
