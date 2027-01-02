import { test, expect } from "@playwright/test";
import {
  weighted,
  distribute,
  password,
  isBaunEmail,
  isValidStudentNumber,
  maskName,
  sanitizeAudit,
} from "../packages/domain/index.mjs";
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
test("BAÜN e-posta ve öğrenci numarası doğrulama kuralları", () => {
  expect(isBaunEmail("ogrenci@ogr.balikesir.edu.tr", false)).toBe(true);
  expect(isBaunEmail("akademik@balikesir.edu.tr", false)).toBe(true);
  expect(isBaunEmail("ogrenci@ogr.balikesir.edu.test", false)).toBe(false);
  expect(isBaunEmail("ogrenci@ogr.balikesir.edu.test", true)).toBe(true);
  expect(isBaunEmail("user@other-university.edu.tr", true)).toBe(false);
  expect(isBaunEmail("user@example.test", true)).toBe(false);
  expect(isBaunEmail("user@balikesir.edu.tr.evil.test", true)).toBe(false);
  expect(isValidStudentNumber("202413709001")).toBe(true);
  expect(isValidStudentNumber("202112345")).toBe(true);
  expect(isValidStudentNumber("012")).toBe(false);
  expect(isValidStudentNumber("2024ABC9001")).toBe(false);
});
test("Kişisel veri maskeleme ve denetim kaydı temizleme", () => {
  expect(maskName("Efe Aslan")).toBe("E*** A***");
  expect(maskName("Selin")).toBe("S***");
  expect(maskName("")).toBe("Doğrulanmış Sahip");
  const clean = sanitizeAudit({
    target: "u1",
    password: "secret",
    token: "abc",
    qr: "xyz",
    nested: { secretKey: "1", note: "ok" },
  }) as Record<string, unknown>;
  expect(clean.password).toBeUndefined();
  expect(clean.token).toBeUndefined();
  expect(clean.qr).toBeUndefined();
  expect((clean.nested as Record<string, unknown>).secretKey).toBeUndefined();
  expect((clean.nested as Record<string, unknown>).note).toBe("ok");
});
