import sharp from "sharp";
import { digest } from "../server/store.ts";
const fixturePhoto = await sharp({
  create: { width: 600, height: 400, channels: 3, background: "#668eae" },
})
  .png()
  .toBuffer();
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.ts";
const dir = mkdtempSync(join(tmpdir(), "bridge-browser-"));
const { app, store } = await createApp({
  dir,
  origin: "http://localhost:4312",
  signal: {
    close() {},
    async call(user, method) {
      if (method === "listContacts")
        return ["Maya", "Alex"].map((uuid) => ({ uuid, name: uuid }));
      if (method === "getAvatar")
        return { data: fixturePhoto.toString("base64") };
      if (method === "startLink")
        return {
          deviceLinkUri: "sgnl://linkdevice?uuid=browser-fixture&pub_key=test",
        };
      if (method === "finishLink") {
        await new Promise((r) => setTimeout(r, 3000));
        return { number: "+10000000000" };
      }
      if (method === "listGroups") {
        if (
          store.db
            .prepare("SELECT 1 FROM selected_groups WHERE user_id=?")
            .get(user)
        ) {
          const samples = [
            ["Maya", "Anyone around for the demo night on Thursday?", 0],
            ["Alex", "I’ll be there. Bringing the new prototype.", 0],
            ["You", "Count me in. See you at 6.", 1],
            ["Maya", "Perfect. I’ll share the location here tomorrow.", 0],
          ];
          for (let i = 0; i < samples.length; i++)
            store.db
              .prepare(
                "INSERT OR IGNORE INTO messages VALUES(?,?,?,?,?,?,?,NULL)",
              )
              .run(
                digest(user + "-sample-" + i),
                user,
                "builders",
                samples[i][0],
                store.vault.text(user, `body:${digest(user + "-sample-" + i)}`, String(samples[i][1])),
                Date.now() - 3600000 + i * 60000,
                samples[i][2],
              );
        }
        if (
          store.db
            .prepare("SELECT 1 FROM messages WHERE id=?")
            .get(digest(user + "-sample-0"))
        )
          store.db
            .prepare("INSERT OR IGNORE INTO photos VALUES(?,?,?,?,?)")
            .run(
              digest(user + "-photo"),
              digest(user + "-sample-0"),
              store.vault.bytes(user, `photo:${digest(user + "-photo")}`, fixturePhoto),
              600,
              400,
            );
        return [
          {
            id: "builders",
            name: "Bridge builders",
            isMember: true,
            members: [{ uuid: "Maya" }, { uuid: "Alex" }],
          },
          { id: "sf", name: "San Francisco", isMember: true },
          { id: "design", name: "Design & product", isMember: true },
          { id: "private", name: "Family", isMember: true },
        ];
      }
      if (method === "send" || method === "sendReaction")
        return { timestamp: Date.now() };
      return {};
    },
  },
});
// Independent browser contexts represent different visitors, but share localhost.
// Isolate only anonymous signup quotas in this fixture; production limits remain intact.
app.addHook("onRequest",async req=>{if(req.url==="/api/session")Object.defineProperty(req,"ip",{value:crypto.randomUUID()});});
await app.listen({ port: 4312, host: "127.0.0.1" });
process.on(
  "SIGTERM",
  () =>
    void app.close().then(() => {
      rmSync(dir, { recursive: true, force: true });
      process.exit(0);
    }),
);
