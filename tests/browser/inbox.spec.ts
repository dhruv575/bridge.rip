import { test, expect } from "@playwright/test";
test("login, approved inbox, compose, and logout", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your people. One quiet place." }),
  ).toBeVisible();
  await page.getByLabel("Username").fill("reviewer");
  await page.getByLabel("Password").fill("browser-test-password");
  await page.getByRole("button", { name: "Enter your space" }).click();
  await expect(
    page.getByRole("heading", { name: "Cosign builders" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Hello from the browser test");
  await page.getByRole("button", { name: "Send ↗" }).click();
  await expect(page.getByText("Hello from the browser test")).toBeVisible();
  await page.screenshot({
    path: "test-results/inbox-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/inbox-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
});
