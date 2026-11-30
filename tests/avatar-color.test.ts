import { test } from "node:test";
import assert from "node:assert/strict";
import { avatarColor } from "../shared/avatarColor";
test("avatar identity is consistent in a DM and in a channel", () => {
  assert.equal(avatarColor("dm:signal-person-123"), avatarColor("signal-person-123"));
  assert.ok(new Set(Array.from({ length: 20 }, (_, index) => avatarColor(`person-${index}`))).size >= 6);
});
