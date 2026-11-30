import { test } from "node:test";
import assert from "node:assert/strict";
import { editMentions } from "../shared/mentionRanges.ts";
test("editing mentions preserves UTF-16 offsets and removes tags edited internally", () => {
  const mention = { start: 3, length: 4, recipient: "sam" };
  assert.deepEqual(editMentions("Hi @Sam", "Hi @Sam!", [mention]), [mention]);
  assert.deepEqual(editMentions("Hi @Sam", "?? Hi @Sam", [mention]), [
    { ...mention, start: 6 },
  ]);
  assert.deepEqual(editMentions("Hi @Sam", "Hi @Pam", [mention]), []);
  assert.deepEqual(editMentions("Hi @Sam", "@Sam", [mention]), [
    { ...mention, start: 0 },
  ]);
});
