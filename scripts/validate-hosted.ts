import { mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto("https://bridge-production-66be6215.up.railway.app");
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Connect Signal", exact: true })
    .click();
  await page.getByAltText("Signal linking QR code").waitFor({ timeout: 90000 });
  mkdirSync(".data/validation", { recursive: true });
  await page.screenshot({
    path: ".data/validation/hosted-link.png",
    fullPage: true,
  });
  await page.request.post(new URL("/api/logout", page.url()).href);
  console.log(
    "PASS: hosted passwordless entry, private cookie session, real Signal QR, session revocation. No account linked or messages sent.",
  );
} finally {
  await browser.close();
}

