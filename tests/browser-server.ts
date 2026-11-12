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
    async call(_u, m) {
      if (m === "listGroups")
        return [{ id: "test-group", name: "Cosign builders", isMember: true }];
      if (m === "send") return { timestamp: Date.now() };
      return {};
    },
  },
});
const id = store.addUser("reviewer", "browser-test-password", true);
store.db
  .prepare("UPDATE users SET account=? WHERE id=?")
  .run("+10000000000", id);
store.db
  .prepare("INSERT INTO allowed_groups VALUES(?,?)")
  .run("test-group", "Cosign builders");
await app.listen({ port: 4312, host: "127.0.0.1" });
process.on(
  "SIGTERM",
  () =>
    void app.close().then(() => {
      rmSync(dir, { recursive: true, force: true });
      process.exit(0);
    }),
);
