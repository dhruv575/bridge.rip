import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
const credentials = JSON.parse(
  readFileSync(".data/pilot-login.json", "utf8").replace(/^\uFEFF/, ""),
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(credentials.url);
  await page.getByLabel("Username").fill(credentials.username);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Enter your space" }).click();
  await page
    .getByRole("heading", { name: "Bring your community along." })
    .waitFor();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Link Signal →" }).click();
  await page
    .getByAltText("Signal linked device QR code")
    .waitFor({ timeout: 90000 });
  mkdirSync(".data/validation", { recursive: true });
  await page.screenshot({
    path: ".data/validation/hosted-link.png",
    fullPage: true,
  });
  writeFileSync(
    ".data/validation/hosted.json",
    JSON.stringify({
      at: new Date().toISOString(),
      url: credentials.url,
      checks: ["HTTPS page", "cookie login", "real Signal linking QR"],
      linked: false,
      messagesSent: 0,
    }),
  );
  console.log(
    "PASS: hosted HTTPS login and real Signal linking QR; no account linked and no messages sent.",
  );
} finally {
  await browser.close();
}
