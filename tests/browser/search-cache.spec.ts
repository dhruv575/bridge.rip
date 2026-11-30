import { finishOnboarding } from "./onboarding";
import {test,expect} from "@playwright/test";
test("search reopens from authenticated encrypted cache without downloading history",async({page})=>{
 let pages=0;page.on("request",r=>{if(r.url().includes("/vault/search-page"))pages++;});
 await page.goto("/");await page.getByRole("button",{name:"Connect Signal",exact:true}).click();
 await finishOnboarding(page, ["Bridge builders"]);
 await page.request.post("/api/messages",{data:{group:"builders",body:"cachecanaryprivatecontent",requestId:crypto.randomUUID()}});

 const search=async()=>{await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();await page.getByRole("searchbox",{name:"Search messages"}).fill("cachecanary");await expect(page.locator(".inline-result")).toHaveCount(1);};
 await search();expect(pages).toBeGreaterThan(0);
 await expect.poll(()=>page.evaluate(()=>new Promise<boolean>((resolve,reject)=>{const r=indexedDB.open("bridge-search",1);r.onsuccess=()=>{const db=r.result;const rows=db.transaction("snapshots").objectStore("snapshots").getAll();rows.onsuccess=()=>{const encrypted=rows.result.length>0&&rows.result.every(row=>row.ciphertext instanceof ArrayBuffer&&row.iv instanceof Uint8Array&&!JSON.stringify(row).includes("cachecanary"));db.close();resolve(encrypted);};rows.onerror=()=>reject(rows.error);};r.onerror=()=>reject(r.error);}))).toBe(true);
 // A warm global index was used above. The first cold reload creates the narrower server snapshot.
 await page.reload(); await search();
 const scopedDownloads=pages;
 await expect.poll(()=>page.evaluate(()=>new Promise<boolean>(resolve=>{const r=indexedDB.open("bridge-search",1);r.onsuccess=()=>{const db=r.result;const q=db.transaction("snapshots").objectStore("snapshots").getAllKeys();q.onsuccess=()=>{resolve(q.result.some(k=>String(k).endsWith(':["builders"]')));db.close();};};}))).toBe(true);
 await page.reload(); await search(); expect(pages).toBe(scopedDownloads);
});
