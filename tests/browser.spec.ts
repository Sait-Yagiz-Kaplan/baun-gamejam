import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
const reports = "test-results/screens";
test.beforeAll(() => fs.mkdirSync(reports, { recursive: true }));
async function signin(p: Page, user: string) {
  await p.goto("/?tab=Giriş");
  await p.locator("[name=email]").fill(user + "@example.test");
  await p.locator("[name=password]").fill(process.env.DEMO_PASSWORD!);
  await p.locator("form button").click();
  await expect(p.locator("h2").first()).toContainText("Merhaba");
}
for (const width of [1440, 390])
  test("Ana sayfa ve arşiv " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (x) => errors.push(x.message));
    page.on("response", (x) => {
      if (x.status() >= 400) errors.push(x.url());
    });
    await page.setViewportSize({ width, height: 940 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Kış Jam");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: reports + "/" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByLabel("Temayı değiştir").click();
    await page.locator(".card").last().click();
    await page.getByText("Oyun vitrini").click();
    await expect(
      page.getByText("Ay İstasyonu", { exact: false }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
test("Yönetici girişi, adaylar ve Excel indirme", async ({ page }) => {
  await signin(page, "admin");
  await page.locator("aside").getByText("Adaylar").click();
  await expect(page.locator("details").first()).toBeVisible();
  await page.screenshot({ path: reports + "/panel.png", fullPage: true });
  await page.locator("aside").getByText("Organizasyon").click();
  const download = page.waitForEvent("download", { timeout: 12000 });
  await page.getByRole("button", { name: "Excel" }).click();
  const file = await download;
  expect(
    fs
      .readFileSync(await file.path())
      .subarray(0, 2)
      .toString(),
  ).toBe("PK");
  await page.getByLabel("Çıkış").click();
  await expect(page.locator("h1")).toBeVisible();
});
test("Katılımcı mobil çalışma alanı ve görev ekleme", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signin(page, "efe");
  await page
    .getByLabel("Etkinlik", { exact: true })
    .selectOption({ label: "Kampüs Jam" });
  await expect(page.getByText("Devam oranı", { exact: false })).toBeVisible();
  await page.locator("aside").getByText("Takım", { exact: true }).click();
  await page.getByText("Takım işlemleri").click();
  const title = "Test " + Date.now();
  const f = page.locator("form").filter({ hasText: "Görev ekle" });
  await f.locator("textarea").fill(title);
  await f.locator("button").click();
  await expect(page.getByText(title, { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
test("İzole HTML5 oyun çerçevesi", async ({ page }) => {
  await page.goto("/");
  await page.locator(".card").last().click();
  await page.getByText("Oyun vitrini").click();
  await page.getByText("Oyunu aç").click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("button").click();
  await expect(frame.locator("span")).toContainText("/ 5");
  expect(await frame.locator("body").evaluate(() => self.origin)).toBe("null");
  expect(
    await frame.locator("body").evaluate(() => {
      try {
        return document.cookie;
      } catch {
        return "isolated";
      }
    }),
  ).toBe("isolated");
});
test("Yerel durum API süresi", async ({ request }) => {
  const samples = [];
  for (let i = 0; i < 40; i++) {
    const t = performance.now(),
      r = await request.get("/api/state");
    expect(r.ok()).toBeTruthy();
    await r.body();
    samples.push(performance.now() - t);
  }
  samples.sort((a, b) => a - b);
  console.log(
    "40 seri istek p50 / p95 (ms)",
    samples[19].toFixed(2),
    samples[37].toFixed(2),
  );
});
