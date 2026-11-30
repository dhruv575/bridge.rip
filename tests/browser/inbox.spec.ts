import { finishOnboarding } from "./onboarding";
import { test, expect } from "@playwright/test";
test("passwordless linking, private chat selection, messaging and mobile back navigation", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Connect Signal", exact:true }),
  ).toBeVisible();
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page.screenshot({ path: "test-results/connect-desktop.png" });
  await page
    .getByRole("button", { name: "Connect Signal", exact: true })
    .click();
  await expect(page.getByAltText("Signal linking QR code")).toBeVisible();
  await page.screenshot({ path: "test-results/qr-desktop.png" });
  await finishOnboarding(page, ["Bridge builders","San Francisco","Design & product"]);
  await expect(page.getByAltText("Photo shared in chat")).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText("Photo shared in chat")
        .evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBeGreaterThan(0);
  const media = page.getByRole("region", { name: "Shared media" }).first();
  await expect(media.locator(".media-tile")).toHaveCount(1);
  await expect(media.getByRole("link", { name: "Download photo", exact: true })).toBeVisible();
  const mediaBox = await media.boundingBox();
  expect(mediaBox!.width).toBeLessThanOrEqual(720);
  await page.getByRole("button", { name: "Open photo", exact: true }).click();
  await expect(page.getByAltText("Full-size chat photo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByAltText("Full-size chat photo")).toHaveCount(0);

  await expect(
    page.getByRole("heading", { name: "Bridge builders" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Family/ })).toHaveCount(0);
  await page.getByRole("navigation",{name:"Workspace navigation"}).getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("searchbox", { name: "Search messages" }).fill("demo night");
  await expect(page.getByRole("heading", { name: "Search", exact: true })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search messages", exact: true })).toHaveCount(1);
  await expect(page.locator(".inline-result")).toHaveCount(1);
  await expect(page.locator("mark.search-match")).toContainText("demo night");
  await page.locator(".inline-result").first().click();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("I’ll bring the updated designs.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent to Signal" })).toBeVisible();
  await expect(page.locator(".slack-send")).toHaveAttribute("data-sent", "true");
  await expect(
    page.getByRole("log").getByText("I’ll bring the updated designs."),
  ).toBeVisible();
  await page.getByLabel("Files to attach").setInputFiles({
    name: "demo.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Shared file contents"),
  });
  await expect(page.getByText("demo.txt", { exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("@Ma");
  await page.getByRole("option", { name: "Maya" }).click();
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(composer).toHaveValue("@Maya ");
  await composer.fill("@Maya https://example.com");
  await expect(composer).toHaveValue("@Maya https://example.com");
  const linkedSend = page.waitForResponse(response => response.url().endsWith("/api/messages") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Send message" }).click();
  expect((await linkedSend).ok()).toBe(true);
  await expect(
    page.getByRole("log").getByRole("button", { name: "@Maya", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("log").getByRole("link", { name: /demo.txt/ }),
  ).toBeVisible();
  await expect(page.getByRole("log").locator(".file-card small")).toContainText("Text · 1 KB");
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("log")
    .getByRole("link", { name: /demo.txt/ })
    .click();
  expect((await downloadPromise).suggestedFilename()).toBe("demo.txt");
  await expect(
    page.getByRole("log").locator('a[href="https://example.com/"]'),
  ).toHaveCount(2);
  await page
    .getByRole("log")
    .getByRole("button", { name: "@Maya", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Message on Signal", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Maya", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("complementary", { name: "Conversations" })
      .getByRole("button", { name: "Maya", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Bridge builders", exact: true })
    .click();
  await page.screenshot({ path: "test-results/inbox-desktop.png" });
  const first = page.getByRole("log").locator("article.message").first();
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => first.getByAltText("Photo shared in chat").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await first.hover();
  await first.getByRole("button", { name: "React to message" }).click();
  await page
    .getByRole("dialog", { name: "Choose a reaction" })
    .getByRole("button", {
      name: "React " + String.fromCodePoint(0x1f44d),
      exact: true,
    })
    .click();
  await expect(
    first.getByRole("button", { name: /1 reactions, including you/ }),
  ).toBeVisible();
  await first.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator(".composer-reply")).toContainText("Maya");
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Reply with clear context");
  await page.getByRole("button", { name: "Send message" }).click();
  const reply = page
    .getByRole("log")
    .locator("article.message")
    .filter({ hasText: "Reply with clear context" });
  await expect(reply.locator(".quoted-message")).toContainText("demo night");
  await reply.locator(".quoted-message").click();
  await expect(first).toHaveClass(/message-focused/);
  await first.hover();
  await first.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "More tools", exact:true }).click();
  await page.getByRole("button", { name: "Saved messages", exact:true }).click();
  await expect(page.locator(".saved-item")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Waiting for reply", exact: true })
    .click();
  await expect(page.locator(".saved-state")).toContainText(
    "Waiting for a reply",
  );
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(
    page.locator(".resource-row").filter({ hasText: "demo.txt" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Search messages", exact: true })
    .fill("demo");
  await expect(page.locator(".inline-result")).not.toHaveCount(0);
  await expect(page.locator("mark.search-match").first()).toContainText("demo");
  await page.screenshot({ path: "test-results/workspace-search.png" });
  await page.getByRole("button", { name: "Open server channels", exact: true }).click();

  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page
    .getByRole("button", { name: "Import history", exact: true })
    .click();
  const historical = Array.from({ length: 205 }, (_, i) => ({
    group: "builders",
    sender: "historical-sender",
    senderName: "Historical Sender",
    body: "Historical message " + i,
    timestamp: Date.now() - 86400000 + i,
    outgoing: false,
  }));
  await page.getByLabel("History file").setInputFiles({
    name: "history.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ account: "+10000000000", messages: historical }),
    ),
  });
  await page
    .getByRole("button", { name: "Import 205 messages", exact: true })
    .click();
  await expect(
    page
      .getByRole("status")
      .getByText("History imported. Your chats are ready."),
  ).toBeVisible({timeout:15000});
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button",{name:"Open server channels",exact:true}).click();
  await expect(
    page.getByRole("button", { name: "Load older messages" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Load older messages" }).click();
  if(await page.getByRole("button", { name: "Load older messages" }).count())await page.getByRole("button", { name: "Load older messages" }).click();
  await expect(
    page.getByText("Historical message 0", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(
    page.getByText("Historical message 0", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/history-desktop.png" });
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("A draft to keep");
  await page.getByRole("button", { name: /San Francisco/ }).click();
  await page.getByRole("button", { name: /Bridge builders/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toHaveValue("A draft to keep");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Back to chats" }).click();
  await expect(
    page.getByRole("heading", { name: "My server", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/inbox-mobile-list.png" });
  await page.getByRole("button", { name: /Bridge builders/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/inbox-mobile.png" });
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("button", { name: "End session" }).click();
  await expect(
    page.getByRole("button", { name: "Connect Signal", exact:true }),
  ).toBeVisible();
  // First setup requires a chat; the completed server survives reload.
  await page.getByRole("button", {name:"Connect Signal",exact:true}).click();
  await expect(page.getByRole("heading", { name: "Create a server" })).toBeVisible({ timeout: 15000 });
  await page.getByLabel("Server name", { exact: true }).fill("My server");
  await page.getByRole("button", { name: "Choose chats", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Create server/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Bridge builders$/ }).check();
  await page.getByRole("button", { name: /^Create server/ }).click();
  await page.getByRole("button", { name: "Open server", exact: true }).click();
  await expect(page.getByRole("heading", {name:"My server",exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", {name:"My server",exact:true})).toBeVisible();
  await expect(page.getByRole("heading", {name:"Create a server"})).toHaveCount(0);
  expect(errors).toEqual([]);
});
