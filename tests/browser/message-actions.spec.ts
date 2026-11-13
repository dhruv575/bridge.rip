import { test, expect, type Page } from "@playwright/test";
async function openInbox(page: Page) {
  await page.request.post("/api/session", { data: { consent: true } });
  await page.request.post("/api/link", { data: { consent: true } });
  await expect
    .poll(async () => (await (await page.request.get("/api/me")).json()).linked)
    .toBe(true);
  await page.request.put("/api/groups", { data: { ids: ["builders"] } });
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Cosign builders",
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
    .getByRole("heading", { name: "Cosign builders", exact: true, level: 2 })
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
  await page.getByRole("heading", { name: "Cosign builders", exact: true, level: 2 }).hover();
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
    .getByRole("heading", { name: "Cosign builders", exact: true, level: 2 })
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
      .locator(".tools-page")
      .getByRole("textbox", { name: "Search all messages" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toHaveValue("Keep this draft");
  await page.locator(".slack-messages").evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect(
    page.getByRole("button", { name: "Jump to latest", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Jump to latest", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Jump to latest", exact: true }),
  ).toHaveCount(0);
  await row.hover();
  await page.screenshot({ path: "test-results/message-hover-desktop.png" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await react.click();
  await expect(picker).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(input).toHaveAttribute("placeholder", "Message Cosign builders");
  expect((await input.boundingBox())!.height).toBeLessThan(45);
  await input.fill("One\nTwo\nThree");
  expect((await input.boundingBox())!.height).toBeGreaterThan(55);
  await input.fill("");
  for (const [name, selector] of [["People", ".person-card"], ["Search", ".results-count"], ["Library", ".results-count"], ["Catch up", ".tools-results"], ["Follow-ups", ".tools-empty"], ["Settings", ".settings-section"]]) {
    await page.getByRole("button", { name: name === "Follow-ups" ? "Later" : name, exact: true }).click();
    if (name === "Search") {
      await expect(page.locator(".tools-page").getByRole("heading", {name, exact:true})).toHaveCount(0);
      await expect(page.locator(".tools-search").getByRole("textbox", {name:"Search all messages", exact:true})).toBeVisible();
    } else await expect(page.locator(".tools-page").getByRole("heading", {name, exact:true})).toBeVisible();
    await expect(page.locator(selector).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: `test-results/page-${name.replaceAll(" ", "-")}.png`});
  }
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.locator(".tools-search").getByRole("textbox", {name:"Search all messages", exact:true}).fill("location");
  await expect(page.locator(".search-result")).not.toHaveCount(0);
  await expect(page.locator(".search-result").first().getByRole("button", {name:"Jump to message", exact:true})).toBeVisible();
  await expect(page.locator("mark.search-match").first()).toHaveText(/location/i);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"test-results/page-search-mobile.png"});
  // A poll (including a reaction update) must not drag a reader 60px back to the bottom.
  await page.setViewportSize({width:1000,height:800});
  let polls = 0;
  const stamp = Date.now() - 200000;
  await page.route("**/api/messages?**", route => {
    polls++;
    return route.fulfill({json:Array.from({length:200},(_,i)=>({id:"scroll-"+i,sender:"maya",senderName:"Maya",body:"A message to read while new activity arrives.",timestamp:stamp+i*1000,outgoing:0,expires:null,reactions:i===0&&polls>1?[{emoji:"ok",count:polls,mine:false,people:[]}]:[]}))});
  });
  await page.getByRole("button", {name:"Home",exact:true}).click();
  await expect(page.locator("article.message")).toHaveCount(200);
  await page.locator(".slack-messages").evaluate(el => { el.scrollTop = el.scrollHeight-el.clientHeight-60; el.dispatchEvent(new Event("scroll")); });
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
      .getByRole("button", { name: "Cosign builders", exact: true })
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

