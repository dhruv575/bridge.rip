import { test, expect, type Page } from "@playwright/test";
async function openInbox(page: Page) {
  await page.request.post("/api/session", { data: { consent: true } });
  await page.goto("/");
  await expect.poll(async () => (await (await page.request.get("/api/me")).json()).vaultKey).toBeTruthy();
  await page.request.post("/api/link", { data: { consent: true } });
  await expect
    .poll(async () => (await (await page.request.get("/api/me")).json()).linked)
    .toBe(true);
  await page.request.put("/api/groups", { data: { ids: ["builders"] } });
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Bridge builders",
      exact: true,
      level: 2,
      includeHidden: true,
    }),
  ).toBeAttached();
  await expect(page.locator("article.message")).toHaveCount(4);
}
test("message actions overlay without reflow, support keyboard, dismissal and shortcuts", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openInbox(page);
  const row = page.locator("article.message").last(),
    toolbar = row.locator(".message-action-row");
  await page
    .getByRole("heading", { name: "Bridge builders", exact: true, level: 2 })
    .hover();
  await expect(toolbar).toHaveCSS("opacity", "0");
  const before = await row.boundingBox();
  await row.hover();
  await expect(toolbar).toHaveCSS("opacity", "1");
  expect((await row.boundingBox())!.height).toBe(before!.height);
  expect(await toolbar.innerText()).toBe("");
  await row
    .getByRole("button", { name: "Copy message text", exact: true })
    .click();
  await expect(
    row.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "location",
  );
  await page.getByRole("heading", { name: "Bridge builders", exact: true, level: 2 }).hover();
  await expect(toolbar).toHaveCSS("opacity", "0");
  await row.hover();
  const react = row.getByRole("button", { name: "React to message" });
  await react.click();
  const picker = page.getByRole("dialog", { name: "Choose a reaction" });
  await expect(picker).toBeVisible();
  expect((await row.boundingBox())!.height).toBe(before!.height);
  const rect = await picker.boundingBox(),
    viewport = page.viewportSize()!;
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(viewport.width);
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(viewport.height);
  await page.keyboard.press("ArrowRight");
  await expect(
    picker.getByRole("button", { name: "React \u2764\ufe0f", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(react).toBeFocused();
  await row.focus();
  await page.keyboard.press("e");
  await expect(picker).toHaveAttribute("data-keyboard", "true");
  await page
    .getByRole("heading", { name: "Bridge builders", exact: true, level: 2 })
    .click();
  await expect(picker).toHaveCount(0);
  await row.focus();
  await page.keyboard.press("r");
  await expect(page.locator(".composer-reply")).toContainText("Maya");
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Keep this draft");
  await expect(page.locator(".channel-draft")).toHaveText("Draft");
  await page.keyboard.press("Control+k");
  await expect(
    page
      .getByRole("searchbox", { name: "Search messages" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Close search", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toHaveValue("Keep this draft");
  await page.locator(".slack-messages").evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
  });
  // Compact conversations do not need a permanent latest control.
  const away = await page.locator(".slack-messages").evaluate(el=>el.scrollHeight-el.clientHeight);
  if(away>160) {
    const latest=page.getByRole("button",{name:"Jump to latest",exact:true});
    if(await latest.count())await latest.click();
  }
  await row.hover();
  await page.screenshot({ path: "test-results/message-hover-desktop.png" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await react.click();
  await expect(picker).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(input).toHaveAttribute("placeholder", "Message Bridge builders");
  expect((await input.boundingBox())!.height).toBeLessThan(45);
  await input.fill("One\nTwo\nThree");
  expect((await input.boundingBox())!.height).toBeGreaterThan(55);
  await input.fill("");
  for (const [name, selector] of [["People", ".person-card"], ["Library", ".results-count"], ["Catch up", ".tools-results"], ["Saved messages", ".tools-empty"], ["Settings", ".settings-disclosure"]]) {
    if(name!=="Library")await page.getByRole("button",{name:"More tools",exact:true}).click();
    await page.getByRole("button",{name,exact:true}).last().click();
    await expect(page.locator(selector).first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`test-results/page-${name.replaceAll(" ","-")}.png`});
  }
  await page.getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("searchbox",{name:"Search messages"}).fill("location");
  await expect(page.locator(".inline-result").first()).toBeVisible();
  await expect(page.locator("mark.search-match").first()).toHaveText(/location/i);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/page-search-mobile.png"});
  // A poll (including a reaction update) must not drag a reader 60px back to the bottom.
  await page.setViewportSize({width:1000,height:800});
  let polls = 0;
  const stamp = Date.now() - 200000;
  await page.route("**/api/messages/sync?**", route => {
    polls++;
    return route.fulfill({json:{reset:true,cursor:polls,hasMore:false,removed:[],messages:Array.from({length:200},(_,i)=>({id:"scroll-"+i,sender:"maya",senderName:"Maya",body:"A message to read while new activity arrives.",timestamp:stamp+i*1000,outgoing:0,expires:null,reactions:i===0&&polls>1?[{emoji:"ok",count:polls,mine:false,people:[]}]:[]}))}});
  });
  await page.getByRole("button", {name:"Open server channels",exact:true}).click();
  await expect(page.locator("article.message")).toHaveCount(200);
  await page.locator(".slack-messages").evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new Event("scroll"));});
  await expect(page.getByRole("button",{name:"Jump to latest",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Jump to latest",exact:true}).click();
  await expect(page.getByRole("button",{name:"Jump to latest",exact:true})).toHaveCount(0);
  await page.locator(".slack-messages").evaluate(el => { el.dispatchEvent(new WheelEvent("wheel",{deltaY:-60,bubbles:true}));el.scrollTop = el.scrollHeight-el.clientHeight-60; el.dispatchEvent(new Event("scroll")); });
  const beforePoll = polls;
  await expect.poll(()=>polls).toBeGreaterThan(beforePoll);
  await expect.poll(()=>page.locator(".slack-messages").evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop)).toBe(60);


});
test("touch screens expose an explicit action toggle and keep picker inside the viewport", async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: "http://localhost:4312",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await openInbox(page);
    await page
      .getByRole("button", { name: "Bridge builders", exact: true })
      .click();
    const row = page.locator("article.message").last();
    await row
      .getByRole("button", { name: "Message actions", exact: true })
      .tap();
    await row.getByRole("button", { name: "React to message" }).tap();
    const picker = page.getByRole("dialog", { name: "Choose a reaction" });
    await expect(picker).toBeVisible();
    await expect(picker).toHaveCSS("opacity", "1");
    const box = await picker.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: "test-results/message-actions-touch.png" });
    await picker.getByRole("button", { name: "Close reactions" }).tap();
    await expect(picker).toHaveCount(0);
  } finally {
    await context.close();
  }
});



test("desktop reactions are compact attached pills and wrap without colliding with the next message",async({page})=>{
 await openInbox(page);
 await page.route("**/api/messages/sync?**",async route=>{
  const response=await route.fetch(),data=await response.json();
  data.reset=true;
  const all=await (await page.request.get("/api/messages?group=builders")).json();
  data.messages=all.map((m:any,i:number)=>({...m,outgoing:i===2?1:m.outgoing,reactions:i===1?[{emoji:"\u2764\ufe0f",count:2,mine:true,people:["You","Maya"]},{emoji:"\u{1f44d}",count:12,mine:false,people:[]},{emoji:"\u{1f602}",count:1000,mine:false,people:[]},{emoji:"\u{1f389}",count:3,mine:false,people:[]}]:i===2?[{emoji:"\u{1f525}",count:1,mine:false,people:[]}]:[]}));
  await route.fulfill({json:data});
 });
 await expect(page.locator(".reaction-chip")).toHaveCount(5);
 await expect(page.locator("article.message.outgoing .reaction-bar")).toHaveCSS("justify-content",/^(flex|flow)-start$/);
 await expect(page.locator("article.message:not(.outgoing) .reaction-bar").first()).toHaveCSS("justify-content",/^(flex|flow)-end$/);
 const chip=page.locator('.reaction-chip').first();
 await expect(chip).toHaveAttribute("aria-pressed","true");
 expect((await chip.boundingBox())!.height).toBe(28);
 const row=page.locator("article.message").nth(1),next=page.locator("article.message").nth(2);
 const bar=await row.locator(".reaction-bar").boundingBox(),bubble=await row.locator(".slack-message-content").boundingBox();
 expect(bar!.y+bar!.height).toBeGreaterThan(bubble!.y+bubble!.height);
 expect(bar!.y+bar!.height).toBeLessThan((await next.boundingBox())!.y);
 await page.getByRole("heading",{name:"Bridge builders",exact:true}).hover();
 await page.screenshot({path:"test-results/desktop-reactions.png"});
 await row.hover();await row.getByRole("button",{name:"React to message",exact:true}).click();
 await expect(page.getByRole("dialog",{name:"Choose a reaction"})).toBeVisible();
 await expect(page.getByRole("dialog",{name:"Choose a reaction"})).toHaveCSS("opacity","1");
 await page.screenshot({path:"test-results/desktop-reaction-picker.png"});
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog",{name:"Choose a reaction"})).toHaveCount(0);
 await page.setViewportSize({width:720,height:800});
 const wrapped=await row.locator(".reaction-bar").boundingBox();
 expect(wrapped!.height).toBeGreaterThan(28);
 expect(wrapped!.y+wrapped!.height).toBeLessThan((await next.boundingBox())!.y);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test("reading position survives polling, history prepends and late media resizing",async({page})=>{
 await openInbox(page);
 const stamp=Date.now()-500000;
 let rows=Array.from({length:200},(_,i)=>({id:"anchor-"+i,groupId:"builders",sender:"maya",senderName:"Maya",body:"Message "+i+" in a long conversation.",timestamp:stamp+i*1000,outgoing:0,expires:null}));
 let polls=0;
 await page.route("**/api/messages/sync?**",route=>{polls++;return route.fulfill({json:{reset:true,cursor:polls,hasMore:false,removed:[],messages:rows}});});
 await expect(page.locator("article.message")).toHaveCount(200);
 const viewport=page.locator(".slack-messages"),anchor=page.locator("#message-anchor-100");
 await viewport.dispatchEvent("wheel",{deltaY:-500});
 await anchor.evaluate(el=>el.scrollIntoView({block:"center"}));
 await viewport.evaluate(el=>el.dispatchEvent(new Event("scroll")));
 const offset=()=>anchor.evaluate(el=>el.getBoundingClientRect().top-document.querySelector(".slack-messages")!.getBoundingClientRect().top);
 const before=await offset(),previous=polls;
 await expect.poll(()=>polls).toBeGreaterThan(previous);
 expect(Math.abs((await offset())-before)).toBeLessThan(2);
 rows=[...Array.from({length:10},(_,i)=>({...rows[0],id:"older-"+i,timestamp:stamp-10000+i})),...rows];
 await expect(page.locator("article.message")).toHaveCount(210);
 expect(Math.abs((await offset())-before)).toBeLessThan(2);
 // An earlier thumbnail resolving changes height after the message render.
 await page.locator("#message-anchor-80").evaluate(el=>{el.style.minHeight="250px";});
 await expect.poll(async()=>Math.abs((await offset())-before)).toBeLessThan(2);
 await expect(page.getByRole("button",{name:"Jump to latest",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Jump to latest",exact:true}).click();
 await expect.poll(()=>viewport.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThan(2);
});

test("typing mentions opens inline choices and inserts at cursor without sending", async ({page})=>{
 await page.route("**/api/members?*",route=>route.fulfill({json:[{id:"alice",name:"Alice Chen"},{id:"bob",name:"Bob Lee"}]}));
 await openInbox(page);
 const input=page.getByRole("textbox",{name:"Message",exact:true});
 expect((await page.locator(".slack-composer").boundingBox())!.height).toBeLessThanOrEqual(44);
 await input.fill("hello @al");
 const picker=page.getByRole("listbox",{name:"Mention a member"});
 await expect(picker).toBeVisible();
 await expect(picker.getByRole("option")).toHaveCount(1);
 await expect(picker.getByRole("option")).toHaveCSS("color","rgb(255, 255, 255)");
 await page.screenshot({path:"test-results/inline-mentions.png"});
 await input.press("Tab");
 await expect(input).toHaveValue("hello @Alice Chen ");
 await expect(picker).not.toBeVisible();
 await expect(input).toBeFocused();
 await input.fill("@nobody");
 await input.press("Enter");
 await expect(input).toHaveValue("@nobody");
 await input.press("Escape");
 await expect(picker).not.toBeVisible();
 await input.fill("contact@example.com");
 await expect(picker).not.toBeVisible();
});

test("search expands in the existing header and glass retains readable controls", async ({page}) => {
  await openInbox(page);
  const header=page.locator('.server-header');
  const before=await header.boundingBox();
  const composer=page.locator('textarea').first();
  await composer.fill('Unsent draft');
  await page.getByRole('button',{name:'Search conversation',exact:true}).click();
  const input=header.getByRole('searchbox',{name:'Search messages'});
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('placeholder','Search this conversation');
  const after=await header.boundingBox();
  expect(after!.y).toBe(before!.y);
  expect(after!.height).toBe(before!.height);
  await expect(page.locator('.conversation-inline-search')).toHaveCount(1);
  await expect(page.locator('.conversation-inline-search')).toHaveCSS('backdrop-filter','blur(22px) saturate(1.65)');
  await header.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
  await page.screenshot({path:'.tools/glass-search-desktop.png'});
  await input.press('Escape');
  await expect(page.getByRole('button',{name:'Search conversation',exact:true})).toBeVisible();
  await expect(composer).toHaveValue('Unsent draft');
  await page.setViewportSize({width:393,height:852});
  await page.getByRole('button',{name:'Bridge builders',exact:true}).click();
  await page.getByRole('button',{name:'Search conversation',exact:true}).click();
  await expect(input).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await header.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
  await page.screenshot({path:'.tools/glass-search-mobile-web.png'});
});

 test('private collection opens, searches locally and attaches without sending',async({page})=>{
 await openInbox(page);
 let saved=false;
 const item={id:'12345678-1234-4234-8234-123456789012',title:'Party parrot',tags:['celebrate'],mime:'image/gif',size:34,created:Date.now(),url:'/api/collection/12345678-1234-4234-8234-123456789012/media'};
 await page.route('**/api/collection',r=>r.fulfill({json:saved?[item]:[]}));
 await page.route('**/api/collection/*',async r=>{if(r.request().method()==='PUT'){saved=true;await r.fulfill({json:item});}else await r.continue();});
 await page.route('**/api/collection/*/media',r=>r.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.getByRole('button',{name:'Add to message',exact:true}).click();
 await page.getByRole('button',{name:'Your collection',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Your collection'});await expect(dialog).toBeVisible();
 await expect(dialog.getByText('Make it yours')).toBeVisible();
 await dialog.getByLabel('Add GIF or image').setInputFiles({name:'party.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
 await dialog.getByLabel('Title',{exact:true}).fill('Party parrot');await dialog.getByLabel('Tags',{exact:true}).fill('celebrate');
 await dialog.getByRole('button',{name:'Save to collection'}).click();await expect(dialog.getByRole('button',{name:'Attach Party parrot'})).toBeVisible();
 await dialog.getByLabel('Search collection').fill('absent');await expect(dialog.getByText('No matches')).toBeVisible();await dialog.getByLabel('Search collection').fill('celebrate');
 await expect(dialog.locator('img')).toHaveJSProperty('complete',true);
 await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth',1);
 await page.screenshot({path:'.tools/private-collection-desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'.tools/private-collection-phone.png'});
 await dialog.getByRole('button',{name:'Attach Party parrot'}).click();await expect(dialog).not.toBeVisible();await expect(page.locator('article.message')).toHaveCount(4);
 });


test('GIF catalog searches inline and adds required attribution without sending',async({page})=>{
 await openInbox(page);
 const item={id:'12345678-1234-4234-a234-123456789012',title:'Celebrating cat',tags:['celebrate'],caption:'A cat cheers',ocr:'YAY',artist:'Example Artist',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',source:'https://example.com/cat',size:34,mime:'image/gif',url:'/api/catalog/12345678-1234-4234-a234-123456789012/media',thumbnail:'/api/catalog/12345678-1234-4234-a234-123456789012/thumbnail'};
 await page.route('**/api/catalog?*',r=>r.fulfill({json:{items:[item],total:1,catalogTotal:10000,next:null}}));
 await page.route('**/api/catalog/*/*',r=>r.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.getByRole('button',{name:'Add to message',exact:true}).click();await page.getByRole('button',{name:'Your collection',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Your collection'});await dialog.getByRole('button',{name:'Browse GIFs',exact:true}).click();await dialog.getByLabel('Search GIF library').fill('celebrate');await expect(dialog.getByRole('button',{name:'Attach Celebrating cat'})).toBeVisible();await expect(dialog.getByRole('link',{name:/CC BY 4.0.*Example Artist/})).toHaveAttribute('href','https://example.com/cat');await dialog.getByRole('button',{name:'Attach Celebrating cat'}).click();await expect(dialog).not.toBeVisible();await expect(page.locator('article.message')).toHaveCount(4);
 const draft=page.getByRole('textbox',{name:'Message',exact:true});await expect(draft).toHaveValue(/Example Artist/);
});

test('live R2 catalog renders decrypted previews and searches captions',async({page})=>{
 test.skip(process.env.CATALOG_LIVE_TEST!=='1','Requires configured private R2 storage');
 await openInbox(page);await page.getByRole('button',{name:'Add to message',exact:true}).click();await page.getByRole('button',{name:'Your collection',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Your collection'});await dialog.getByRole('button',{name:'Browse GIFs',exact:true}).click();await expect(dialog.locator('article')).toHaveCount(48,{timeout:60000});await expect(dialog.locator('img').first()).toHaveJSProperty('complete',true);await expect.poll(()=>dialog.locator('img').first().evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
 await page.screenshot({path:'.tools/gif-catalog-desktop.png'});await dialog.getByLabel('Search GIF library').fill('laugh');await expect.poll(()=>dialog.locator('article').count()).toBeLessThan(48);await expect.poll(()=>dialog.locator('article').count()).toBeGreaterThan(0);await expect(dialog.getByRole('alert')).toHaveCount(0);await page.setViewportSize({width:390,height:844});await page.screenshot({path:'.tools/gif-catalog-phone.png'});expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
