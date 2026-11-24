import { test, expect } from "@playwright/test";
import { seal } from "../../src/vaultCrypto.ts";

test("search and library share encrypted history and render decrypted preview images", async ({page}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page.getByRole("button",{name:"Connect Signal",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Build your first server"})).toBeVisible({timeout:15000});
  await page.getByRole("checkbox",{name:"Cosign builders"}).check();
  await page.getByRole("button",{name:"Open inbox"}).click();
  await expect(page.getByRole("heading",{name:"Cosign builders",exact:true})).toBeVisible();
  const me=await (await page.request.get("/api/me")).json();
  await page.request.post("/api/messages",{data:{group:"builders",body:"coslackpreview https://example.com/preview",requestId:crypto.randomUUID()}});
  const pixel="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
  await page.route("**/api/link-preview",async route=>{
    const {messageId}=route.request().postDataJSON();
    await route.fulfill({json:{payload:seal(JSON.stringify({title:"Encrypted preview title",description:"Restored preview",image:pixel}),me.vaultKey,`preview:${messageId}`)}});
  });
  let downloads=0;
  await page.route("**/api/vault/messages?**",async route=>{
    downloads++; await new Promise(resolve=>setTimeout(resolve,1200)); await route.continue();
  });
  const downloading=page.waitForRequest(r=>r.url().includes("/api/vault/search-page"));
  await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("searchbox",{name:"Search messages"}).fill("coslackpreview");
  await downloading;
  await page.getByRole("button",{name:"Library",exact:true}).click();
  const card=page.locator('.resource-row .link-preview');
  await expect(card).toContainText("Encrypted preview title");
  await expect.poll(()=>card.locator("img").evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  expect(downloads).toBe(1);
  await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("searchbox",{name:"Search messages",exact:true}).fill("coslackpreview");
  await expect(page.locator(".inline-result")).toHaveCount(1);
  await expect(page.locator(".inline-result")).toContainText("coslackpreview");
  expect(downloads).toBe(1);
  await page.screenshot({path:"test-results/search-polished.png"});

  // A large library must fetch only visible thumbnails, and search must not
  // fetch attachment bodies at all. Long names must stay inside both layouts.
  const fixtureTime=Date.now();
  const messages=Array.from({length:60},(_,i)=>({
    id:`fixture-${i}`,body:seal("galleryfixture "+"Long message ".repeat(35),me.vaultKey,`body:fixture-${i}`),
    sender:"fixture",senderName:"A long sender name",groupId:"builders",groupName:"A channel with a longer name",timestamp:fixtureTime-i,
    files:[{id:`fixture-${i}`,url:`/api/files/fixture-${i}`,name:seal("Image-"+"long-name-".repeat(15)+i+".png",me.vaultKey,`filename:fixture-${i}`),mime:"image/png",size:300}],
  }));
  await page.route("**/api/vault/messages?**",route=>route.fulfill({json:{messages,next:null}}));
  const fetched=new Set<string>();
  await page.route("**/api/files/fixture-*",route=>{
    const id=route.request().url().split("/").pop()!;fetched.add(id);
    return route.fulfill({json:{encrypted:seal(pixel.split(",")[1],me.vaultKey,`file:${id}`),mime:"image/png"}});
  });
  const revision=await (await page.request.get("/api/vault/revision")).json();
  await page.route("**/api/vault/search-page**",route=>route.fulfill({json:{...revision,messages,next:null}}));
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{const r=indexedDB.deleteDatabase("bridge-search");r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error);}));
  await page.reload();
  await page.getByRole("button",{name:"Library",exact:true}).click();
  await expect(page.locator(".resource-row")).toHaveCount(50);
  await expect.poll(()=>fetched.size).toBeGreaterThan(0);
  expect(fetched.size).toBeLessThan(15);
  await page.screenshot({path:"test-results/library-polished.png"});
  await page.locator(".resource-row").nth(25).scrollIntoViewIfNeeded();
  await expect.poll(()=>fetched.has("fixture-25")).toBe(true);
  await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("searchbox",{name:"Search messages"}).fill("galleryfixture");
  await expect(page.locator(".inline-result")).toHaveCount(50);
  await expect(page.locator(".inline-result").first()).toContainText("galleryfixture");
  expect(await page.locator(".inline-result img[src^='blob:']").count()).toBe(0);
  await page.setViewportSize({width:390,height:844});
  expect(await page.locator(".conversation-inline-search").evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.screenshot({path:"test-results/search-polished-mobile.png"});
});
