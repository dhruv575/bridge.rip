import { test, expect } from "@playwright/test";
test("passwordless linking, private chat selection, messaging and mobile back navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Connect Signal" }),
  ).toBeVisible();
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page.screenshot({ path: "test-results/connect-desktop.png" });
  await page
    .getByRole("button", { name: "Connect Signal", exact: true })
    .click();
  await expect(page.getByAltText("Signal linking QR code")).toBeVisible();
  await page.screenshot({ path: "test-results/qr-desktop.png" });
  await expect(
    page.getByRole("heading", { name: "Choose your chats" }),
  ).toBeVisible({ timeout: 15000 });
  await page.getByRole("checkbox", { name: "Cosign builders" }).check();
  await page.getByRole("checkbox", { name: "San Francisco" }).check();
  await page.getByRole("checkbox", { name: "Design & product" }).check();
  await page.screenshot({ path: "test-results/choose-desktop.png" });
  await page.getByRole("button", { name: "Open inbox" }).click();
  await expect(page.getByAltText("Photo shared in chat")).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText("Photo shared in chat")
        .evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Open photo", exact: true }).click();
  await expect(page.getByAltText("Full-size chat photo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByAltText("Full-size chat photo")).toHaveCount(0);

  await expect(
    page.getByRole("heading", { name: "Cosign builders" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Family/ })).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("I’ll bring the updated designs.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("log").getByText("I’ll bring the updated designs."),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/inbox-desktop.png" });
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
  await page
    .getByLabel("History file")
    .setInputFiles({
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
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Load older messages" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Load older messages" }).click();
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
  await page.getByRole("button", { name: /San Francisco No messages/ }).click();
  await page.getByRole("button", { name: /Cosign builders/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toHaveValue("A draft to keep");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Back to chats" }).click();
  await expect(
    page.getByRole("heading", { name: "Chats", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/inbox-mobile-list.png" });
  await page.getByRole("button", { name: /Cosign builders/ }).click();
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
  await page.getByRole("button", { name: "End session" }).click();
  await expect(
    page.getByRole("heading", { name: "Connect Signal" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
