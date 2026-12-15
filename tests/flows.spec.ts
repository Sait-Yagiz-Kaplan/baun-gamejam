import { test, expect } from "@playwright/test";
test("Organizatör taslağı, kopya, dağılım ve arşiv", async ({ request }) => {
  const headers = { origin: process.env.APP_ORIGIN!, "x-jam": "1" };
  const call = async (op: string, data: Record<string, string>) => {
    const res = await request.post("/api/" + op, { headers, data });
    expect(res.status(), op).toBe(200);
    return res.json();
  };
  await call("login", {
    email: "org@example.test",
    password: process.env.DEMO_PASSWORD!,
  });
  const state = async (e = "") =>
    (await request.get("/api/state" + (e ? "?e=" + e : ""))).json();
  const main = (await state()).ev;
  await call("role", {
    e: main.id,
    email: "aday@example.test",
    role: "Mentor",
  });
  const mentor = (await state()).roles.find(
    (x: { role: string }) => x.role === "Mentor",
  );
  await call("unassign", { e: main.id, uid: mentor.uid, role: "Mentor" });
  expect((await state()).roles).not.toContainEqual(mentor);
  expect(main.metrics.minutes).toBe(90);
  const preview = await call("preview", { e: main.id, size: "3" });
  const p = preview.preview[0];
  await call("allocate", { e: main.id, size: "3", [p.uid]: String(p.team) });
  expect((await state(main.id)).teams).toHaveLength(1);
  const title = "Yeni " + Date.now();
  await call("copy", { e: main.id, title });
  const draft = (await state()).events.find(
    (x: { title: string }) => x.title === title,
  );
  expect(draft.status).toBe("Taslak");
  const cfg = {
    ...draft.config,
    threshold: String(draft.config.threshold),
    e: draft.id,
    title,
    seats: "100",
    opens: draft.opens,
    closes: draft.closes,
    starts: draft.starts,
    ends: draft.ends,
    results: draft.results,
  };
  for (const status of ["Yayında", "Arşiv"]) {
    await call("edit", { ...cfg, status });
    expect((await state(draft.id)).ev.status).toBe(status);
  }
  await call("logout", {});
  expect((await state()).u.id).toBeUndefined();
});
test("İstek sınırı ve kimliksiz veri izolasyonu", async ({ request }) => {
  const headers = { origin: process.env.APP_ORIGIN!, "x-jam": "1" };
  for (let i = 0; i < 16; i++) {
    const r = await request.post("/api/forgot", {
      headers,
      data: { email: "unregistered@example.test" },
    });
    if (i === 15) expect(r.status()).toBe(429);
  }
  expect((await request.get("/api/verify?id=invalid")).status()).toBe(400);
  expect((await request.get("/api/openapi")).status()).toBe(200);
});
