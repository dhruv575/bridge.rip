import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createApp } from "../server/app.ts";
import { ingest } from "../server/ingest.ts";
const PEER = "11111111-1111-4111-8111-111111111111";
async function setup(t: any) {
  const dir = mkdtempSync(join(tmpdir(), "bridge-workspace-"));
  let last: any;
  const { app, store } = await createApp({ allowLegacyStorageForTests: true,
    dir,
    signal: {
      close() {},
      async call(_u, method, params) {
        last = { method, params };
        if (method === "listGroups")
          return [
            {
              id: "builders",
              name: "Builders",
              isMember: true,
              members: [{ uuid: PEER }],
            },
          ];
        if (method === "listContacts") return [{ uuid: PEER, name: "Maya" }];
        if (method === "send" || method === "sendReaction")
          return { timestamp: Date.now() };
        return {};
      },
    },
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const user = store.addDevice(),
    other = store.addDevice();
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+1111", user);
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+2222", other);
  const token = store.issueSession(user),
    otherToken = store.issueSession(other);
  const req = (
    url: string,
    method: any = "GET",
    payload?: any,
    credential = token,
    headers: any = {},
  ) =>
    app.inject({
      url,
      method,
      payload,
      headers: { authorization: "Bearer " + credential, ...headers },
    });
  await req("/api/groups", "PUT", { ids: ["builders"] });
  const stamp = Date.now() - 86400000 * 100;
  const event = (body: string, timestamp = stamp, extra: any = {}) => ({
    account: "+1111",
    envelope: {
      sourceUuid: PEER,
      sourceName: "Maya",
      dataMessage: {
        timestamp,
        message: body,
        groupInfo: { groupId: "builders" },
        ...extra,
      },
    },
  });
  const id = ingest(
    store,
    user,
    event("I recommend an immigration lawyer. https://example.com/legal"),
  )!;
  return {
    app,
    store,
    user,
    other,
    token,
    otherToken,
    req,
    id,
    event,
    get last() {
      return last;
    },
  };
}
test("full history search, saved reminders, library, people, MCP respect ownership and source deletion", async (t) => {
  const f = await setup(t);
  assert.equal((await f.req("/api/search?q=immigr")).json().total, 1);
  assert.equal(
    (
      await f.req(
        "/api/search?q=" +
          encodeURIComponent('from:"Maya" in:"Builders" lawyer has:link'),
      )
    ).json().total,
    1,
  );
  assert.equal(
    (await f.req("/api/search?q=lawyer", "GET", undefined, f.otherToken)).json()
      .total,
    0,
  );
  assert.equal(
    (await f.req("/api/search?q=" + encodeURIComponent('" OR 1=1 --')))
      .statusCode,
    200,
  );
  const library = (await f.req("/api/library")).json();
  assert.equal(library.total, 1);
  assert.equal(library.items[0].sources[0].id, f.id);
  assert.equal((await f.req("/api/people")).json()[0].id, PEER);
  assert.equal(
    (
      await f.req("/api/saved/" + f.id, "PUT", {
        state: "waiting",
        due: Date.now() - 1,
        note: "Ask for introduction",
      })
    ).statusCode,
    200,
  );
  assert.equal((await f.req("/api/saved")).json()[0].state, "waiting");
  assert.equal(
    (await f.req("/api/saved", "GET", undefined, f.otherToken)).json().length,
    0,
  );
  const token = (
    await f.req("/api/mcp/tokens", "POST", { label: "Test" })
  ).json().token;
  const rpc = (method: string, params: any = {}) =>
    f.req("/api/mcp", "POST", { jsonrpc: "2.0", id: 1, method, params }, token);
  assert.equal(
    (await rpc("initialize")).json().result.protocolVersion,
    "2025-06-18",
  );
  assert.equal((await rpc("tools/list")).json().result.tools.length, 3);
  const result = (
    await rpc("tools/call", {
      name: "search_messages",
      arguments: { q: "lawyer" },
    })
  ).json();
  assert.equal(JSON.parse(result.result.content[0].text).total, 1);
  assert.equal(
    (
      await f.req(
        "/api/messages",
        "POST",
        { group: "builders", body: "Must not send", requestId: randomUUID() },
        token,
      )
    ).statusCode,
    401,
  );
  f.store.db.prepare("DELETE FROM messages WHERE id=?").run(f.id);
  assert.equal((await f.req("/api/search?q=lawyer")).json().total, 0);
  assert.equal((await f.req("/api/saved")).json().length, 0);
  assert.equal((await f.req("/api/library")).json().total, 0);
  const key = (await f.req("/api/mcp/tokens")).json()[0].id;
  await f.req("/api/mcp/tokens/" + key, "DELETE");
  assert.equal((await rpc("tools/list")).statusCode, 401);
});
test("Signal reactions add, replace, remove and quote replies resolve their original message", async (t) => {
  const f = await setup(t),
    target = f.store.db.prepare("SELECT * FROM messages WHERE id=?").get(f.id)!;
  ingest(
    f.store,
    f.user,
    f.event("", Date.now(), {
      reaction: {
        emoji: "\u{1f44d}",
        targetAuthorUuid: PEER,
        targetSentTimestamp: target.timestamp,
      },
    }),
  );
  assert.equal(
    (await f.req("/api/message/" + f.id)).json().reactions[0].count,
    1,
  );
  const now = Date.now() + 10;
  ingest(
    f.store,
    f.user,
    f.event("", now, {
      reaction: {
        emoji: "\u{1f44d}",
        targetAuthorUuid: PEER,
        targetSentTimestamp: target.timestamp,
        isRemove: true,
      },
    }),
  );
  ingest(
    f.store,
    f.user,
    f.event("", now - 1, {
      reaction: {
        emoji: "\u{1f44d}",
        targetAuthorUuid: PEER,
        targetSentTimestamp: target.timestamp,
      },
    }),
  );
  assert.equal(
    (await f.req("/api/message/" + f.id)).json().reactions.length,
    0,
  );
  const input = { emoji: "\u{1f44d}", requestId: randomUUID() };
  assert.equal(
    (await f.req("/api/messages/" + f.id + "/reactions", "POST", input))
      .statusCode,
    200,
  );
  assert.equal(f.last.method, "sendReaction");
  assert.equal(f.last.params.targetAuthor, PEER);
  assert.deepEqual(f.last.params.groupId, ["builders"]);
  assert.equal(
    (await f.req("/api/message/" + f.id)).json().reactions[0].mine,
    true,
  );
  assert.equal(
    (
      await f.req("/api/messages/" + f.id + "/reactions", "POST", {
        emoji: "two words",
        requestId: randomUUID(),
      })
    ).statusCode,
    400,
  );
  const reply = await f.req("/api/messages", "POST", {
    group: "builders",
    body: "Thanks for the recommendation",
    replyTo: f.id,
    requestId: randomUUID(),
  });
  assert.equal(reply.statusCode, 200, reply.body);
  assert.equal(f.last.params.quoteTimestamp, target.timestamp);
  assert.equal(f.last.params.quoteAuthor, PEER);
  const replies = (await f.req("/api/messages?group=builders")).json(),
    sent = replies.find((m: any) => m.outgoing);
  assert.equal(sent.quote.id, f.id);
  assert.match(sent.quote.body, /immigration/);
  f.store.db.prepare("DELETE FROM messages WHERE id=?").run(f.id);
  assert.equal(
    (await f.req("/api/message/" + sent.id)).json().quote.body,
    "Original message unavailable",
  );
  assert.equal(
    f.store.db.prepare("SELECT count(*) n FROM reactions").get()!.n,
    0,
  );
});
test("backend-managed stable-ID images are shared only through authorized person routes", async (t) => {
  const f = await setup(t),
    png = await sharp({
      create: { width: 12, height: 12, channels: 3, background: "#36a" },
    })
      .png()
      .toBuffer();
  const put = () =>
    f.req("/api/admin/people/" + PEER + "/image", "PUT", png, f.token, {
      "content-type": "application/octet-stream",
    });
  assert.equal((await put()).statusCode, 403);
  f.store.db.prepare("UPDATE users SET admin=1 WHERE id=?").run(f.user);
  assert.equal((await put()).statusCode, 200);
  const first = await f.req("/api/direct/avatar?recipient=" + PEER);
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers["content-type"], "image/webp");
  assert.equal(
    (
      await f.req(
        "/api/direct/avatar?recipient=" + PEER,
        "GET",
        undefined,
        f.otherToken,
      )
    ).statusCode,
    404,
  );
  await f.req("/api/groups", "PUT", { ids: ["builders"] }, f.otherToken);
  const second = await f.req(
    "/api/direct/avatar?recipient=" + PEER,
    "GET",
    undefined,
    f.otherToken,
  );
  assert.deepEqual(first.rawPayload, second.rawPayload);
  await f.req("/api/groups", "PUT", { ids: [] });
  assert.equal(
    (await f.req("/api/direct/avatar?recipient=" + PEER)).statusCode,
    404,
  );
});


test("unread positions are account scoped, monotonic, exclude sent/expired messages and retain later arrivals",async t=>{
 const f=await setup(t);
 const stamp=Date.now()-10000;
 ingest(f.store,f.user,f.event("new incoming",stamp));
 f.store.db.prepare("INSERT INTO messages VALUES(?,?,?,?,?,?,?,NULL)").run("own",f.user,"builders","self","sent",stamp+1,1);
 f.store.db.prepare("INSERT INTO messages VALUES(?,?,?,?,?,?,?,?)").run("expired",f.user,"builders",PEER,"expired",stamp+2,0,Date.now()-1);
 const groups=()=>f.req("/api/groups").then(r=>r.json());
 assert.equal((await groups()).find((g:any)=>g.id==="builders").unread,2);
 assert.equal((await f.req("/api/read","POST",{group:"builders",through:stamp})).statusCode,200);
 assert.equal((await groups()).find((g:any)=>g.id==="builders").unread,0);
 await f.req("/api/read","POST",{group:"builders",through:stamp-1000});
 ingest(f.store,f.user,f.event("later",stamp+5));
 assert.equal((await groups()).find((g:any)=>g.id==="builders").unread,1);
 assert.equal(f.store.db.prepare("SELECT last_read FROM read_state WHERE user_id=?").get(f.user)?.last_read,stamp);
 assert.equal(f.store.db.prepare("SELECT last_read FROM read_state WHERE user_id=?").get(f.other),undefined);
 const scoped=await f.req("/api/vault/search-page?groups="+encodeURIComponent(JSON.stringify(["nonexistent"])));
 assert.equal(scoped.statusCode,200);assert.equal(scoped.json().messages.length,0);
 const included=await f.req("/api/vault/search-page?groups="+encodeURIComponent(JSON.stringify(["builders"])));
 assert.ok(included.json().messages.length>0);assert.ok(included.json().messages.every((m:any)=>m.groupId==="builders"));
});


test("Signal linked-device reads resolve sender/timestamp, survive out-of-order import and never echo peer receipts",async t=>{
 const f=await setup(t),stamp=Date.now()-10000;
 const incoming=ingest(f.store,f.user,f.event("incoming",stamp))!;
 const sync=(timestamp:number,source="+1111")=>({account:"+1111",envelope:{sourceNumber:source,syncMessage:{readMessages:[{senderUuid:PEER,timestamp}]}}});
 ingest(f.store,f.user,sync(stamp,"+9999"));
 assert.equal(f.store.db.prepare("SELECT * FROM read_state WHERE user_id=?").get(f.user),undefined);
 ingest(f.store,f.user,{account:"+1111",envelope:{sourceUuid:PEER,receiptMessage:{isRead:true,timestamps:[stamp]}}});
 assert.equal(f.store.db.prepare("SELECT * FROM read_state WHERE user_id=?").get(f.user),undefined);
 ingest(f.store,f.user,sync(stamp));
 assert.equal(f.store.db.prepare("SELECT last_read FROM read_state WHERE user_id=? AND group_id='builders'").get(f.user)?.last_read,stamp);
 assert.equal(f.store.db.prepare("SELECT state FROM signal_read_delivery WHERE message_id=?").get(incoming)?.state,"done");
 ingest(f.store,f.user,sync(stamp+50));
 const late=ingest(f.store,f.user,f.event("arrived after read sync",stamp+50))!;
 assert.equal(f.store.db.prepare("SELECT last_read FROM read_state WHERE user_id=?").get(f.user)?.last_read,stamp+50);
 assert.equal(f.store.db.prepare("SELECT state FROM signal_read_delivery WHERE message_id=?").get(late)?.state,"done");
 assert.equal(f.store.db.prepare("SELECT * FROM read_state WHERE user_id=?").get(f.other),undefined);
});

test("Bridge reads queue bounded Signal receipts, retry failures and treat privacy-disabled empty results as success",async t=>{
 const {ReadSync}=await import("../server/read-sync.ts"),f=await setup(t),stamp=Date.now()-1000;
 const id=ingest(f.store,f.user,f.event("new",stamp))!;
 const calls:any[]=[];let fail=true;
 const worker=new ReadSync(f.store,{close(){},async call(user,method,params){calls.push({user,method,params});if(fail)throw Error("offline");return {results:[]};}});
 await f.req("/api/read","POST",{group:"builders",through:stamp});
 await worker.flush();assert.equal(calls.length,1);assert.equal(calls[0].method,"sendReceipt");assert.equal(calls[0].params.account,"+1111");assert.equal(calls[0].params.type,"read");assert.ok(calls[0].params.targetTimestamps.includes(stamp));
 assert.equal(f.store.db.prepare("SELECT state FROM signal_read_delivery WHERE message_id=?").get(id)?.state,"pending");
 await worker.flush();assert.equal(calls.length,1);
 fail=false;f.store.db.prepare("UPDATE signal_read_delivery SET next_attempt=0").run();
 await worker.flush();assert.equal(f.store.db.prepare("SELECT state FROM signal_read_delivery WHERE message_id=?").get(id)?.state,"done");
 await f.req("/api/read","POST",{group:"builders",through:stamp});await worker.flush();assert.equal(calls.length,2);
 const status=(await f.req("/api/read?group=builders")).json();assert.equal(status.signalPending,0);assert.equal(status.signalSyncedThrough,stamp);
 await worker.close();
});
