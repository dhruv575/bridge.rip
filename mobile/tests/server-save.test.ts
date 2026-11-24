import { test } from "node:test";
import assert from "node:assert/strict";
import { saveServerWithDeadline } from "../serverSave";
test("a server save cannot keep the editor busy indefinitely", async () => {
  await assert.rejects(
    saveServerWithDeadline(() => new Promise(() => {}), 10),
    /selections are kept/,
  );
});
test("server saves return success and preserve actionable failures", async () => {
  assert.deepEqual(
    await saveServerWithDeadline(async () => ({ id: "saved" })),
    { id: "saved" },
  );
  await assert.rejects(
    saveServerWithDeadline(async () => {
      throw Error("Not a member");
    }),
    /Not a member/,
  );
});
