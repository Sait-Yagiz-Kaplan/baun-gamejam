import { test, expect, Page } from "@playwright/test";

async function signin(p: Page, email: string) {
  await p.goto("/?tab=Giriş");
  await p.locator("[name=email]").fill(email);
  await p.locator("[name=password]").fill(process.env.DEMO_PASSWORD!);
  await p.locator("form button").click();
  await expect(p.locator("h2").first()).toContainText("Merhaba");
}

test("G7-01 Mobil 375px başvuru ve program/yoklama ekranları taşma olmadan çalışır", async ({ page, request }) => {
  const st = await (await request.get("/api/state")).json();
  const openEv = st.events.find((x: { title: string }) => x.title === "Kış Jam").id;
  await page.setViewportSize({ width: 375, height: 812 });
  await signin(page, "ogrenci2@ogr.balikesir.edu.test");
  await page.goto(`/?tab=Ba%C5%9Fvur&e=${openEv}`);
  await expect(page.getByText("başvuru formu", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto(`/?tab=Program&e=${openEv}`);
  await expect(page.locator("article").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("G7-02 Erişilebilirlik, klavye atlama bağlantısı, canlı duvar (büyük ekran) ve albüm filtresi", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  // Skip-to-content link and main landmark exist
  await expect(page.locator("a.skip[href='#main-content']")).toBeAttached();
  await expect(page.locator("main#main-content")).toBeVisible();

  // Keyboard Tab reaches interactive controls cleanly
  await page.keyboard.press("Tab");
  const activeTag = await page.evaluate(() => document.activeElement?.tagName);
  expect(["A", "BUTTON"]).toContain(activeTag);

  // Navigate to Wall -> verify album filter, date filter, and Live Big Screen mode!
  await page.goto("/?tab=Duvar");
  await expect(page.getByLabel("Albüm filtresi")).toBeVisible();
  await expect(page.getByLabel("Tarih filtresi")).toBeVisible();
  await page.getByRole("button", { name: "Büyük ekran modu" }).click();
  await expect(page.getByRole("region", { name: "Canlı paylaşım duvarı" })).toBeVisible();
  await page.getByRole("button", { name: "Büyük ekrandan çık" }).click();
  await expect(page.getByRole("button", { name: "Büyük ekran modu" })).toBeVisible();
});

test("G7-03 Sunucu tarafı sayfalama/sıralama ve eşzamanlı API performans ölçümü", async ({ request }) => {
  const headers = { origin: process.env.APP_ORIGIN!, "x-jam": "1" };
  const login = await request.post("/api/login", {
    headers,
    data: { email: "org@example.test", password: process.env.DEMO_PASSWORD! },
  });
  expect(login.status()).toBe(200);

  const st0 = await (await request.get("/api/state")).json();
  const openEv = st0.events.find((x: { title: string }) => x.title === "Kış Jam").id;

  const p1 = await (await request.get(`/api/state?e=${openEv}&page=1&pageSize=2&appSort=gpa`)).json();
  expect(p1.apps.length).toBeLessThanOrEqual(2);
  expect(p1.pagination.apps.page).toBe(1);
  expect(p1.pagination.apps.pageSize).toBe(2);
  expect(p1.pagination.apps.total).toBeGreaterThanOrEqual(p1.apps.length);
  if (p1.apps.length === 2) {
    expect(Number(p1.apps[0].info?.gpa ?? 0)).toBeGreaterThanOrEqual(Number(p1.apps[1].info?.gpa ?? 0));
  }

  // Concurrent load smoke: 20 parallel GET /api/state
  const t0 = performance.now();
  const results = await Promise.all(
    Array.from({ length: 20 }, async () => {
      const s = performance.now();
      const r = await request.get("/api/state");
      await r.body();
      return { status: r.status(), ms: performance.now() - s };
    }),
  );
  const elapsed = performance.now() - t0;
  expect(results.every((r) => r.status === 200)).toBe(true);
  const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
  console.log(
    "20 eszamanli GET /api/state p50 / p95 / toplam (ms)",
    sorted[9].toFixed(2),
    sorted[18].toFixed(2),
    elapsed.toFixed(2),
  );
});
