import { expect, type Page } from "@playwright/test";
export async function finishOnboarding(page: Page, channels: string[]) {
  await expect(
    page.getByRole("heading", { name: "Create a server" }),
  ).toBeVisible({ timeout: 15000 });
  await page.getByLabel("Server name", { exact: true }).fill("My server");
  await page.getByRole("button", { name: "Choose chats", exact: true }).click();
  for (const channel of channels)
    await page
      .getByRole("checkbox", { name: new RegExp(channel + "$") })
      .check();
  await page.getByRole("button", { name: /^Create server/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your server is ready" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open server", exact: true }).click();
  if (channels.length)
    await page
      .getByRole("complementary", { name: "Conversations" })
      .getByRole("button", { name: channels[0], exact: true })
      .click();
}
