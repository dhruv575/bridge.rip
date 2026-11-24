import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, copyFileSync, unlinkSync, rmdirSync, symlinkSync, statfsSync } from "node:fs";
import { resolve, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Run before starting the user's worker, never against an active signal-cli DB.
export function prepareSignalStorage(config:string,user:string) {
  if(!/^[A-Za-z0-9_-]+$/.test(user))throw Error("Invalid Signal storage owner");
  if (process.platform !== "linux") throw Error("Encrypted Signal storage requires a Linux tmpfs runtime");
  const root=resolve(process.env.SIGNAL_VOLATILE_DIR??"/dev/shm/coslack");
  mkdirSync(root,{recursive:true,mode:0o700});
  if(Number(statfsSync(root).type)!==0x01021994)throw Error("Signal temporary storage must be tmpfs");
  const runtime=join(root,user);
  mkdirSync(runtime,{recursive:true,mode:0o700});
  if(lstatSync(runtime).isSymbolicLink())throw Error("Unexpected Signal runtime path");
  const temp=join(runtime,"tmp");mkdirSync(temp,{recursive:true,mode:0o700});
  const attachmentRoot=join(runtime,"attachments");mkdirSync(attachmentRoot,{recursive:true,mode:0o700});
  const attachments=join(config,"attachments");
  if(existsSync(attachments)) {
    const stat=lstatSync(attachments);
    if(stat.isSymbolicLink()) {if(realpathSync(attachments)!==realpathSync(attachmentRoot))throw Error("Unexpected attachment storage path");}
    else {
      // Preserve pending files in volatile storage while removing persistent copies.
      for(const entry of readdirSync(attachments,{withFileTypes:true})) {
        if(!entry.isFile()||entry.isSymbolicLink())throw Error("Unexpected attachment directory entry");
        copyFileSync(join(attachments,entry.name),join(attachmentRoot,entry.name));
        unlinkSync(join(attachments,entry.name));
      }
      rmdirSync(attachments);symlinkSync(attachmentRoot,attachments);
    }
  } else {
    // A symlink from a previous container can be dangling until runtime is recreated.
    try { if(lstatSync(attachments).isSymbolicLink())unlinkSync(attachments); } catch(e:any) {if(e.code!=="ENOENT")throw e;}
    symlinkSync(attachmentRoot,attachments);
  }
  const data=join(config,"data");
  if(existsSync(data)) for(const entry of readdirSync(data,{withFileTypes:true})) {
    if(!entry.isDirectory()||entry.isSymbolicLink()||!entry.name.endsWith(".d"))continue;
    const dbPath=join(data,entry.name,"account.db");
    if(!existsSync(dbPath)||lstatSync(dbPath).isSymbolicLink())continue;
    const db=new DatabaseSync(dbPath);
    try {
      if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='message_send_log_content'").get()) {
        db.exec("PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; DELETE FROM message_send_log; DELETE FROM message_send_log_content; COMMIT; PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
      }
    } finally {db.close();}
  }
  return temp;
}
