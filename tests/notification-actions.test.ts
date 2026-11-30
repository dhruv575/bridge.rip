import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ChatStore, type PendingSend } from "../shared/chatStore.ts";
import { handleNotificationAction } from "../shared/notificationActions.ts";

const message = {
  id: "a".repeat(64),
  groupId: "chat",
  sender: "alice",
  body: "Hello",
  timestamp: 123,
  outgoing: false,
  photos: [],
  files: [],
};
const action = {
  identifier: "notification",
  action: "reply",
  data: { account: "owner", message: message.id, group: "untrusted-group" },
  text: "My reply",
};
function context() {
  let saved: any,
    active = true,
    receipt = "missing";
  const sent: PendingSend[] = [],
    opened: string[] = [];
  const store = new ChatStore({
    read: async () => undefined,
    write: async (value) => {
      saved = value;
    },
  });
  return {
    sent,
    opened,
    setActive: (value: boolean) => {
      active = value;
    },
    setReceipt: (value: string) => {
      receipt = value;
    },
    value: {
      account: "owner",
      current: () => active,
      store: () => store,
      digest: async (input: string) =>
        createHash("sha256").update(input).digest("hex"),
      request: async (path: string) =>
        path.startsWith("/message/") ? message : { state: receipt },
      open: (m: typeof message) => {
        opened.push(m.groupId);
      },
      publish: () => {},
      deliver: async (pending: PendingSend) => {
        assert.ok(saved.outbox.some((p: PendingSend) => p.id === pending.id));
        sent.push(pending);
      },
    },
  };
}
test("notification reply authorizes canonical chat and persists a stable outbox entry", async () => {
  const c = context();
  await handleNotificationAction(action, c.value as any);
  await handleNotificationAction(action, c.value as any);
  assert.equal(c.value.store().pending().length, 1);
  assert.equal(c.sent[0].id, c.sent[1].id);
  assert.equal(c.sent[0].group, "chat");
  assert.deepEqual(c.opened, ["chat", "chat"]);
});
test("replayed sent notification never resends and uncertain delivery keeps its state", async () => {
  const c = context();
  c.setReceipt("sent");
  await handleNotificationAction(action, c.value as any);
  assert.equal(c.sent.length, 0);
  c.setReceipt("unconfirmed");
  await handleNotificationAction(action, c.value as any);
  assert.equal(c.sent[0].state, "unconfirmed");
});
test("notification actions reject another owner and abandon a switched account", async () => {
  const c = context();
  await assert.rejects(
    handleNotificationAction(
      { ...action, data: { ...action.data, account: "other" } },
      c.value as any,
    ),
  );
  c.value.request = async () => {
    c.setActive(false);
    return message;
  };
  await handleNotificationAction(action, c.value as any);
  assert.equal(c.opened.length, 0);
  assert.equal(c.sent.length, 0);
});
test("mark read uses the canonical message timestamp, not data supplied by a push", async () => {
  const c = context();
  const calls: any[] = [];
  const request = c.value.request;
  const ctx = {
    ...c.value,
    request: async (path: string, body?: unknown) => {
      calls.push({ path, body });
      return request(path);
    },
  };
  await handleNotificationAction({ ...action, action: "read" }, ctx as any);
  assert.deepEqual(calls.at(-1), {
    path: "/read",
    body: { group: "chat", through: 123 },
  });
  assert.equal(c.sent.length, 0);
});
