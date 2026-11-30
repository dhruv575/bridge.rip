import {test,expect} from "@playwright/test";
test("search reopens from authenticated encrypted cache without downloading history",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Connect Signal",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Build your first server"})).toBeVisible({timeout:15000});
 await page.getByRole("checkbox",{name:"Bridge builders"}).check();await page.getByRole("button",{name:"Open inbox"}).click();
 await page.request.post("/api/messages",{data:{group:"builders",body:"cachecanaryprivatecontent",requestId:crypto.randomUUID()}});
 let pages=0;page.on("request",r=>{if(r.url().includes("/vault/search-page"))pages++;});
 const search=async()=>{await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();await page.getByRole("searchbox",{name:"Search messages"}).fill("cachecanary");await expect(page.locator(".inline-result")).toHaveCount(1);};
 await search();expect(pages).toBe(1);
 await expect.poll(()=>page.evaluate(()=>new Promise<boolean>((resolve,reject)=>{const r=indexedDB.open("bridge-search",1);r.onsuccess=()=>{const db=r.result;const rows=db.transaction("snapshots").objectStore("snapshots").getAll();rows.onsuccess=()=>{const encrypted=rows.result.length>0&&rows.result.every(row=>row.ciphertext instanceof ArrayBuffer&&row.iv instanceof Uint8Array&&!JSON.stringify(row).includes("cachecanary"));db.close();resolve(encrypted);};rows.onerror=()=>reject(rows.error);};r.onerror=()=>reject(r.error);}))).toBe(true);
 await page.reload();await search();expect(pages).toBe(1);
});
