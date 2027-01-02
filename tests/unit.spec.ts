import { test, expect } from "@playwright/test";
import {
  weighted,
  distribute,
  distributeBalanced,
  parseCreativeDefs,
  password,
  isBaunEmail,
  isValidStudentNumber,
  isValidPhone,
  normalizeGpa,
  parseQuestionDefs,
  computePriorityScore,
  maskName,
  sanitizeAudit,
  inspectZipSafety,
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
test("Telefon, GNO, dinamik soru ve öncelik puanı kuralları", () => {
  expect(isValidPhone("05551234567")).toBe(true);
  expect(isValidPhone("+90 555 123 45 67")).toBe(true);
  expect(isValidPhone("12345")).toBe(false);
  expect(normalizeGpa("3.45")).toBe(3.45);
  expect(normalizeGpa("3,5")).toBe(3.5);
  expect(normalizeGpa("4.01")).toBeNull();
  expect(normalizeGpa("-1")).toBeNull();
  const qs = parseQuestionDefs("Zorunlu soru, Opsiyonel soru?, Tip|textarea|optional");
  expect(qs).toHaveLength(3);
  expect(qs[0].required).toBe(true);
  expect(qs[1].required).toBe(false);
  expect(qs[2].required).toBe(false);
  expect(qs[2].fieldType).toBe("textarea");
  expect(computePriorityScore(80, "2", 1, 5, 5).priorityScore).toBe(90);
  expect(computePriorityScore(80, "1", 0, 5, 5).priorityScore).toBe(80);
});
test("Kategori dengeli takım dağılımı ve yaratıcı girdi şeması", () => {
  const shortage = distributeBalanced(
    [
      { uid: "p1", category: "Programcı" },
      { uid: "p2", category: "Programcı" },
      { uid: "p3", category: "Programcı" },
      { uid: "d1", category: "Tasarımcı" },
    ],
    { size: 2 },
  );
  expect(shortage.ok).toBe(false);

  const balanced = distributeBalanced(
    [
      { uid: "p1", category: "Programcı" },
      { uid: "p2", category: "Programcı" },
      { uid: "p3", category: "Programcı" },
      { uid: "p4", category: "Programcı" },
      { uid: "d1", category: "Tasarımcı" },
      { uid: "d2", category: "Tasarımcı" },
    ],
    { size: 3, minProgrammers: 2, minDesigners: 1 },
  );
  expect(balanced.ok).toBe(true);
  expect(balanced.teamCount).toBe(2);
  for (const t of [1, 2]) {
    const members = balanced.assignments.filter((x) => x.team === t);
    expect(members.filter((x) => x.category === "Programcı")).toHaveLength(2);
    expect(members.filter((x) => x.category === "Tasarımcı")).toHaveLength(1);
  }

  const cDefs = parseCreativeDefs(
    "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
  );
  expect(cDefs.map((x) => x.type)).toEqual([
    "concept",
    "concept",
    "color",
    "color",
    "sentence",
  ]);
});
test("ZIP güvenlik kontrolü (path traversal ve ZIP bombası engeli)", () => {
  function makeSingleEntryZip(fileName: string, compressedSize: number, uncompressedSize: number) {
    const nameBuf = Buffer.from(fileName, "utf8");
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt32LE(compressedSize, 20);
    cd.writeUInt32LE(uncompressedSize, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    nameBuf.copy(cd, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(local.length, 16);
    return Buffer.concat([local, cd, eocd]);
  }
  expect(inspectZipSafety(makeSingleEntryZip("game/index.html", 100, 300)).ok).toBe(true);
  expect(inspectZipSafety(makeSingleEntryZip("../evil.sh", 10, 10)).ok).toBe(false);
  expect(inspectZipSafety(makeSingleEntryZip("/etc/passwd", 10, 10)).ok).toBe(false);
  expect(inspectZipSafety(makeSingleEntryZip("bomb.bin", 100, 200 * 1024 * 1024)).ok).toBe(false);
});
