import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,lstatSync,statfsSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {prepareSignalStorage} from "../server/signal-storage.ts";

test("Signal storage refuses non-Linux persistent plaintext fallback",{skip:process.platform==="linux"},()=>{
  assert.throws(()=>prepareSignalStorage("unused","test"),/Linux tmpfs/);
});
test("Signal attachments use tmpfs and legacy plaintext resend rows are removed before startup",{skip:process.platform!=="linux"},t=>{
  const root=mkdtempSync(join(tmpdir(),"signal-private-")),user=randomUUID();
  const volatile=join("/dev/shm","coslack-test-"+user);
  const previous=process.env.SIGNAL_VOLATILE_DIR;
  process.env.SIGNAL_VOLATILE_DIR=volatile;
  t.after(()=>{if(previous===undefined)delete process.env.SIGNAL_VOLATILE_DIR;else process.env.SIGNAL_VOLATILE_DIR=previous;rmSync(root,{recursive:true,force:true});rmSync(volatile,{recursive:true,force:true});});
  const attachments=join(root,"attachments");mkdirSync(attachments);
  writeFileSync(join(attachments,"photo"),"temporary plaintext");
  const dbdir=join(root,"data","account.d");mkdirSync(dbdir,{recursive:true});
  const path=join(dbdir,"account.db"),db=new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE message_send_log_content(_id INTEGER PRIMARY KEY,content BLOB); CREATE TABLE message_send_log(content_id INTEGER REFERENCES message_send_log_content(_id)); INSERT INTO message_send_log_content VALUES(1,'RESEND-PLAINTEXT-9271'); INSERT INTO message_send_log VALUES(1);");db.close();
  const temp=prepareSignalStorage(root,user);
  assert.equal(Number(statfsSync(temp).type),0x01021994);
  assert.ok(lstatSync(attachments).isSymbolicLink());
  assert.equal(readFileSync(join(attachments,"photo"),"utf8"),"temporary plaintext");
  assert.ok(!readFileSync(path).includes(Buffer.from("RESEND-PLAINTEXT-9271")));
  const check=new DatabaseSync(path);assert.equal(check.prepare("SELECT count(*) n FROM message_send_log_content").get()!.n,0);check.close();
  prepareSignalStorage(root,user);
  process.env.SIGNAL_VOLATILE_DIR=join(root,"disk");
  assert.throws(()=>prepareSignalStorage(root,user),/must be tmpfs/);
  assert.throws(()=>prepareSignalStorage(root,"../escape"),/Invalid Signal/);
});
