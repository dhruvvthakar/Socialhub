import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import sharp from "sharp";
import assert from "node:assert/strict";
const DATA = fs.mkdtempSync(os.tmpdir() + "/relay-ui-");
const env = { PATH: process.env.PATH, DATA, ORIGIN: "http://localhost:4183" };
const server = spawn(process.execPath, ["server.js"], {
  env,
  stdio: "inherit",
});
const worker = spawn(process.execPath, ["worker.js"], {
  env,
  stdio: "inherit",
});
const browser = await chromium.launch({ channel: "chrome" }),
  p = await browser.newPage({ viewport: { width: 1360, height: 880 } });
p.setDefaultTimeout(4000);
p.on("pageerror", console.error);
let click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click(),
  fill = (s, v) => p.getByPlaceholder(s).fill(v);
try {
  await p.goto(env.ORIGIN);
  await p.getByText("Create your workspace").waitFor();
  await p.screenshot({ path: DATA + "/login.png" });
  await fill("you@company.com", "test@example.com");
  await fill("At least 12", "example-test-123");
  await p.locator("form button").click();
  await click("Sign out");
  await fill("you@company.com", "test@example.com");
  await fill("At least 12", "example-test-123");
  await p.locator("input[name=social]").check();
  await click("Sign in");
  await p.getByText(/Facebook login is waiting/).waitFor();
  assert.equal(await p.locator("input[name=secret]").count(), 0);
  await click("Open connection settings");
  await fill("App ID", "123456789");
  await fill("App Secret", "fake-test-secret".replaceAll("-", "a") + "xxxx");
  let redirected;
  await p.route("https://www.facebook.com/**", async (route) => {
    redirected = new URL(route.request().url());
    await route.fulfill({
      status: 200,
      body: "Intercepted before contacting Facebook",
    });
  });
  await click("Save Meta settings");
  await click("Continue with Facebook");
  await p.waitForURL("https://www.facebook.com/**");
  assert.equal(
    redirected.searchParams.get("redirect_uri"),
    env.ORIGIN + "/callback/meta",
  );
  assert(!redirected.href.includes("fakea"));
  await p.goto(
    env.ORIGIN +
      "/callback/meta?error=access_denied&state=" +
      redirected.searchParams.get("state"),
  );
  await p.getByText(/Authorization cancelled/).click();
  await p
    .getByRole("button", { name: "Continue with Facebook", exact: true })
    .waitFor();
  await click("Brands");
  await click("New brand");
  await fill("Brand name", "Studio A");
  await click("Save brand");
  await click("Open workspace");
  await click("Connect account");
  await p.locator("fieldset select").first().selectOption("LinkedIn");
  await fill("Page or profile name", "Demo Org");
  await click("Add manual account");
  await click("Create post");
  await fill("Write a caption", "Review this post");
  await click("Schedule");
  await click("Publishing queue");
  await p.getByText("Review this post").first().click();
  await click("Edit / reschedule");
  await fill("Write a caption", "Revised content");
  await click("Schedule");
  await click("Content calendar");
  await click("List");
  await p.getByText("Revised content").first().waitFor();
  await click("Month");
  const source = await p
    .locator(".calendar>div")
    .evaluateAll((nodes) => nodes.findIndex((n) => n.querySelector(".event")));
  const target = p.locator(".calendar>div").nth(source + 1);
  await target.scrollIntoViewIfNeeded();
  await p.locator(".event").first().dragTo(target, { steps: 15 });
  await p.waitForTimeout(400);
  assert.equal(await target.locator(".event").count(), 1);
  await click("Media library");
  const img = await sharp({
    create: { width: 500, height: 500, channels: 3, background: "#9988cc" },
  })
    .png()
    .toBuffer();
  await p
    .locator("input[type=file]")
    .setInputFiles({ name: "brand.png", mimeType: "image/png", buffer: img });
  await p.getByText("brand.png").first().waitFor();
  await click("Create post");
  await fill("Write a caption", "Manual reminder");
  p.once("dialog", (d) => d.accept());
  await click("Publish now");
  await click("Dashboard");
  await p.waitForTimeout(2600);
  await p.reload();
  await click("Publishing queue");
  await p.locator("em.Action").first().waitFor();
  await click("Dashboard");
  await p.waitForTimeout(400);
  await p.screenshot({ path: DATA + "/dashboard.png" });
  console.log("browser workflow passed");
} finally {
  await p.screenshot({ path: DATA + "/last.png" });
  server.kill();
  worker.kill();
  console.log(DATA);
  await browser.close();
}
