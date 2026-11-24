import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import asar from "@electron/asar";
import { convertDesktopMessage } from "./desktop-history.ts";

// Run explicitly on the computer holding Signal Desktop. Never log keys or bodies.
// The helper uses --ignorewal ONLY to retrieve the key. Actual history is read
// through SQLCipher in a query-only transaction, including the live WAL.
export async function exportDesktopHistory(selection:any) {
  if(process.platform !== "win32")throw Error("Signal Desktop history source requires Windows");
  const selected = Array.isArray(selection) ? selection : selection.groups;
  const members: { id: string; number?: string }[] = Array.isArray(
    selection.members,
  )
    ? selection.members
    : [];
  if (
    !Array.isArray(selected) ||
    selected.some((g) => typeof g.id !== "string")
  )
    throw Error();
  const dir = path.resolve(".tools/history");
  fs.mkdirSync(dir, { recursive: true });
  const reader = path.join(dir, "reader.exe");
  const checksum =
    "7fce53488d871f72ab8d3df81f9aa225bfb225af7572bef3cd40852c744b85db";
  if (!fs.existsSync(reader)) {
    const response = await fetch(
      "https://github.com/bepaald/signalbackup-tools/releases/download/20261102-1/signalbackup-tools_win.exe",
    );
    if (!response.ok) throw Error();
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== checksum)
      throw Error();
    fs.writeFileSync(reader, bytes);
  }
  if (
    createHash("sha256").update(fs.readFileSync(reader)).digest("hex") !==
    checksum
  )
    throw Error();
  const resources = path.join(
    process.env.LOCALAPPDATA!,
    "Programs/signal-desktop/resources",
  );
  const wrapper = asar
    .extractFile(
      path.join(resources, "app.asar"),
      "node_modules\\@signalapp\\sqlcipher\\dist\\index.cjs",
    )
    .toString();
  const binary = path.join(
    resources,
    "app.asar.unpacked/node_modules/@signalapp/sqlcipher/prebuilds/win32-x64/@signalapp+sqlcipher.node",
  );
  const modulePath = path.join(dir, "sqlcipher.cjs");
  fs.writeFileSync(
    modulePath,
    wrapper
      .replace('require("node-gyp-build")', "null")
      .replace(
        "const addon = (0, import_node_gyp_build.default)(ROOT_DIR);",
        "const addon = require(" + JSON.stringify(binary) + ");",
      ),
  );
  const output = execFileSync(reader, ["--showdesktopkey", "--ignorewal"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const key = output.match(/\b[0-9a-f]{64}\b/i)?.[0];
  if (!key) throw Error();
  const { Database } = createRequire(import.meta.url)(modulePath);
  const dbPath = path.join(process.env.APPDATA!, "Signal/sql/db.sqlite");
  if (!fs.existsSync(dbPath)) throw Error();
  const db = new Database(dbPath);
  try {
    db.exec(`PRAGMA key = "x'${key}'"; PRAGMA query_only=ON; BEGIN;`);
    const accountRow = db
      .prepare("SELECT json FROM items WHERE id='number_id'")
      .get();
    const account = JSON.parse(accountRow.json).value.split(".")[0];
    if (!/^\+\d+$/.test(account)) throw Error();
    const selfRow = db
      .prepare("SELECT json FROM items WHERE id='uuid_id'")
      .get();
    const selfAci = selfRow
      ? JSON.parse(selfRow.json).value.split(".")[0]
      : null;
    const resolveIdentity = (id: unknown) => {
      if (typeof id !== "string") return undefined;
      if (id === selfAci || id === account) return account;
      const c = db
        .prepare("SELECT json FROM conversations WHERE id=? LIMIT 1")
        .get([id]);
      if (!c) return id;
      const data = JSON.parse(c.json);
      const result = data.serviceId ?? data.uuid ?? data.e164;
      return result === selfAci ? account : result;
    };
    const messages: any[] = [],
      contacts: { recipient: string; name: string }[] = [];
    const conversations = [
      ...selected.filter((g: any) => !g.id.startsWith("dm:")),
    ];
    for (const member of members) {
      const contact = db
        .prepare(
          "SELECT id,json,name,profileName FROM conversations WHERE json_extract(json,'$.serviceId')=? OR json_extract(json,'$.uuid')=? OR json_extract(json,'$.e164')=? LIMIT 1",
        )
        .get([member.id, member.id, member.number ?? member.id]);
      if (!contact) continue;
      const data = JSON.parse(contact.json);
      const name =
        data.name ||
        contact.name ||
        [data.profileName || contact.profileName, data.profileFamilyName]
          .filter(Boolean)
          .join(" ");
      if (name) contacts.push({ recipient: member.id, name });
      if (
        db
          .prepare(
            "SELECT 1 FROM messages WHERE conversationId=? AND type IN ('incoming','outgoing') LIMIT 1",
          )
          .get([contact.id])
      )
        conversations.push({
          id: "dm:" + member.id,
          conversationId: contact.id,
        });
    }
    let found = 0,
      skipped = 0;
    for (const { id: group, conversationId } of conversations) {
      const conversation = conversationId
        ? { id: conversationId }
        : db
            .prepare(
              "SELECT id FROM conversations WHERE json_extract(json,'$.groupId')=?",
            )
            .get([group]);
      if (!conversation) continue;
      found++;
      const rows = db
        .prepare(
          "SELECT * FROM messages WHERE conversationId=? ORDER BY sent_at,id",
        )
        .all([conversation.id]);
      for (const row of rows) {
        const m = { ...JSON.parse(row.json), ...row },
          sender = m.sourceServiceId ?? m.sourceUuid ?? m.source;
        let name: string | undefined;
        if (sender) {
          const contact = db
            .prepare(
              "SELECT COALESCE(json_extract(json,'$.name'),name) AS name,COALESCE(json_extract(json,'$.profileName'),profileName) AS first,json_extract(json,'$.profileFamilyName') AS last FROM conversations WHERE json_extract(json,'$.serviceId')=? OR json_extract(json,'$.uuid')=? OR json_extract(json,'$.e164')=? LIMIT 1",
            )
            .get([sender, sender, sender]);
          if (contact)
            name =
              contact.name ||
              [contact.first, contact.last].filter(Boolean).join(" ");
        }
        if (m.quote)
          m.quote = {
            ...m.quote,
            author: resolveIdentity(
              m.quote.authorAci ??
                m.quote.authorUuid ??
                m.quote.authorId ??
                m.quote.author,
            ),
          };
        m.reactions = (m.reactions ?? []).map((r: any) => ({
          ...r,
          reactor: resolveIdentity(r.fromId ?? r.fromAci ?? r.reactor),
        }));
        const converted = convertDesktopMessage(m, group, account, name);
        if (converted) messages.push(converted);
        else skipped++;
      }
    }
    db.exec("ROLLBACK");
    return {account, contacts, messages, summary:{selected:selected.length,found,exported:messages.length,skipped}};
  } finally {
    db.close();
  }
}
async function main(){const [selectionFile,outputFile]=process.argv.slice(2);if(!selectionFile||!outputFile)throw Error();const selection=JSON.parse(fs.readFileSync(selectionFile,"utf8").replace(/^\uFEFF/,""));const result=await exportDesktopHistory(selection);const messages=process.argv.includes("--context-only")?result.messages.filter((m:any)=>m.quote||m.reactions?.length):result.messages;fs.writeFileSync(outputFile,JSON.stringify({...result,messages}),{mode:0o600});console.log(JSON.stringify(result.summary));}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(()=>{console.error("History export failed. No keys or private contents were logged.");process.exitCode=1;});
