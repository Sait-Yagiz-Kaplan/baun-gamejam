import { test, expect } from "@playwright/test";
import { weighted, distribute, password } from "../packages/domain/index.mjs";
test("Ağırlıklı puan", () => expect(weighted([30, 70], [90, 40])).toBe(55));
test("Eksik veya aralık dışı puan", () => {
  expect(weighted([30, 70], [1])).toBeNull();
  expect(weighted([1], [101])).toBeNull();
});
test("Dengeli takımlar", () => {
  const rows = distribute(Array(13).fill("Ses"), 4);
  expect(new Set(rows.map((x) => x.i)).size).toBe(13);
  expect(
    [1, 2, 3, 4].map((n) => rows.filter((x) => x.team === n).length),
  ).toEqual([4, 3, 3, 3]);
});
test("Bağımsız parola tuzları", async () => {
  const s = crypto.randomUUID();
  expect(await password(s)).not.toEqual(await password(s));
});
