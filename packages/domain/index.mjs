import { scrypt, randomBytes, createHash } from "node:crypto";
export const token = () => randomBytes(32).toString("hex");
export const digest = (s = "") => createHash("sha256").update(s).digest("hex");
export const password = (s = "", salt = token()) =>
  new Promise((resolve, reject) =>
    scrypt(
      s,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 200000000 },
      (err, b) => (err ? reject(err) : resolve(salt + "." + b.toString("hex"))),
    ),
  );
export function weighted(weights = [1], scores = [0]) {
  if (
    !weights.length ||
    weights.length !== scores.length ||
    !weights.every((x) => Number.isFinite(x) && x > 0) ||
    !scores.every((x) => Number.isFinite(x) && x >= 0 && x <= 100)
  )
    return null;
  return (
    Math.round(
      (100 * weights.reduce((s, w, i) => s + w * scores[i], 0)) /
        weights.reduce((s, w) => s + w, 0),
    ) / 100
  );
}
export function distribute(skills = [""], size = 4, random = Math.random) {
  const order = skills
    .map((skill, i) => ({ skill, i, r: random() }))
    .sort((a, b) => a.skill.localeCompare(b.skill) || a.r - b.r);
  const n = Math.ceil(order.length / size);
  return order.map(({ i }, j) => ({ i, team: (j % n) + 1 }));
}
export function normalizeCategory(raw = "") {
  const v = String(raw || "").trim().toLocaleLowerCase("tr");
  if (v.startsWith("program")) return "Programcı";
  if (v.startsWith("tasar") || v === "sanat" || v === "art" || v === "design")
    return "Tasarımcı";
  return raw ? String(raw).trim() : "Programcı";
}
export function parseCreativeDefs(raw = "") {
  return String(raw || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((item, index) => {
      const [labelPart, typePart] = item.split("|").map((s) => s.trim());
      const inferred =
        typePart ||
        (/renk|color/i.test(labelPart)
          ? "color"
          : /cümle|sentence/i.test(labelPart)
            ? "sentence"
            : "concept");
      return { key: "q" + index, label: labelPart, type: inferred };
    });
}
export function distributeBalanced(
  participants = /** @type {Array<{uid:string,category?:string,skill?:string}>} */ ([]),
  options = /** @type {{size?:number,teamCount?:number,minProgrammers?:number,minDesigners?:number}} */ ({}),
  random = Math.random,
) {
  const size = Math.max(1, Number(options.size || 4));
  const total = participants.length;
  if (!total) return { ok: false, error: "Dağıtılacak katılımcı yok.", assignments: [] };
  const teamCount = options.teamCount
    ? Math.max(1, Number(options.teamCount))
    : Math.ceil(total / size);
  if (teamCount * size < total) {
    return {
      ok: false,
      error: "Takım sayısı ve büyüklüğü tüm katılımcıları kapsamıyor.",
      assignments: [],
    };
  }
  const normalized = participants.map((p) => ({
    ...p,
    cat: normalizeCategory(p.category || p.skill || ""),
  }));
  const programmers = normalized
    .filter((p) => p.cat === "Programcı")
    .sort(() => random() - 0.5);
  const designers = normalized
    .filter((p) => p.cat === "Tasarımcı")
    .sort(() => random() - 0.5);
  const others = normalized
    .filter((p) => p.cat !== "Programcı" && p.cat !== "Tasarımcı")
    .sort(() => random() - 0.5);

  const hasExplicitMin =
    options.minProgrammers !== undefined || options.minDesigners !== undefined;
  const reqProg =
    options.minProgrammers !== undefined
      ? Number(options.minProgrammers)
      : teamCount >= 2 && (programmers.length > 0 || designers.length > 0)
        ? 1
        : 0;
  const reqDes =
    options.minDesigners !== undefined
      ? Number(options.minDesigners)
      : teamCount >= 2 && (programmers.length > 0 || designers.length > 0)
        ? 1
        : 0;

  if (reqProg + reqDes > size) {
    return {
      ok: false,
      error: "Minimum programcı ve tasarımcı toplamı takım büyüklüğünü aşıyor.",
      assignments: [],
    };
  }
  if (programmers.length < teamCount * reqProg) {
    return {
      ok: false,
      error: `Yetersiz programcı sayısı (${programmers.length} mevcut, ${teamCount * reqProg} gerekli).`,
      assignments: [],
    };
  }
  if (designers.length < teamCount * reqDes) {
    return {
      ok: false,
      error: `Yetersiz tasarımcı sayısı (${designers.length} mevcut, ${teamCount * reqDes} gerekli).`,
      assignments: [],
    };
  }
  void hasExplicitMin;

  const teams = Array.from({ length: teamCount }, (_, i) => ({
    team: i + 1,
    members: /** @type {typeof normalized} */ ([]),
  }));

  // First satisfy required designers and programmers on every team
  for (let t = 0; t < teamCount; t++) {
    for (let k = 0; k < reqDes; k++) {
      const d = designers.pop();
      if (d) teams[t].members.push(d);
    }
    for (let k = 0; k < reqProg; k++) {
      const p = programmers.pop();
      if (p) teams[t].members.push(p);
    }
  }

  // Round-robin distribute remaining participants while respecting size cap
  const leftover = [...designers, ...programmers, ...others];
  let idx = 0;
  for (const person of leftover) {
    let placed = false;
    for (let attempt = 0; attempt < teamCount; attempt++) {
      const candidate = teams[(idx + attempt) % teamCount];
      if (candidate.members.length < size) {
        candidate.members.push(person);
        idx = (idx + attempt + 1) % teamCount;
        placed = true;
        break;
      }
    }
    if (!placed) {
      return {
        ok: false,
        error: "Takım büyüklüğü sınırı nedeniyle dağıtım tamamlanamadı.",
        assignments: [],
      };
    }
  }

  const assignments = [];
  for (const t of teams) {
    for (const m of t.members) {
      assignments.push({ uid: m.uid, category: m.cat, team: t.team });
    }
  }
  return { ok: true, teamCount, reqProg, reqDes, assignments };
}
export function isBaunEmail(
  email = "",
  allowSynthetic = false,
  configuredDomains = "",
) {
  const cleaned = String(email || "").trim().toLowerCase();
  const parts = cleaned.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const domain = parts[1];
  const base = (configuredDomains || "ogr.balikesir.edu.tr,balikesir.edu.tr")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  if (base.includes(domain)) return true;
  if (
    allowSynthetic &&
    ["ogr.balikesir.edu.test", "balikesir.edu.test"].includes(domain)
  )
    return true;
  return false;
}
export function isValidStudentNumber(value = "") {
  return /^\d{9,12}$/.test(String(value || "").trim());
}
export function isValidPhone(value = "") {
  const digits = String(value || "").replace(/[\s\-()]+/g, "");
  return /^(\+90|90|0)?5\d{9}$/.test(digits);
}
export function normalizeGpa(value = "") {
  const cleaned = String(value ?? "").trim().replace(",", ".");
  if (!/^\d(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0 || n > 4) return null;
  return Number(n.toFixed(2));
}
export const VALID_GRADES = ["Hazırlık", "1", "2", "3", "4", "Yüksek Lisans"];
export const VALID_CATEGORIES = ["Programcı", "Tasarımcı"];
export const DEFAULT_BAUN_CATALOG = {
  "Mühendislik Fakültesi": [
    "Bilgisayar Mühendisliği",
    "Elektrik-Elektronik Mühendisliği",
    "Endüstri Mühendisliği",
    "Makine Mühendisliği",
    "İnşaat Mühendisliği",
  ],
  "Güzel Sanatlar Fakültesi": [
    "Grafik Sanatlar",
    "Resim",
    "Heykel",
    "Baskı Sanatları",
  ],
  "Fen-Edebiyat Fakültesi": ["Matematik", "Fizik", "Türk Dili ve Edebiyatı"],
  "Mimarlık Fakültesi": ["Mimarlık", "İç Mimarlık"],
  "İktisadi ve İdari Bilimler Fakültesi": [
    "Yönetim Bilişim Sistemleri",
    "İşletme",
  ],
  "Balıkesir Meslek Yüksekokulu": [
    "Bilgisayar Programcılığı",
    "Grafik Tasarımı",
  ],
};
export function parseQuestionDefs(raw = "") {
  return String(raw || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((item, index) => {
      const [labelPart, typePart, reqPart] = item.split("|").map((s) => s.trim());
      const optionalBySuffix = labelPart.endsWith("?");
      const label = optionalBySuffix ? labelPart.slice(0, -1).trim() : labelPart;
      const required =
        reqPart !== undefined
          ? reqPart.toLowerCase() !== "optional" && reqPart.toLowerCase() !== "opsiyonel"
          : !optionalBySuffix;
      const fieldType = typePart || "text";
      return { key: "q" + index, label, fieldType, required };
    });
}
export function computePriorityScore(
  baseScore = 0,
  grade = "",
  priorRejections = 0,
  gradeBonus = 5,
  rejectionBonus = 5,
) {
  const gradePriority = grade === "2" || grade === "3";
  const hasPriorRejection = Number(priorRejections) > 0;
  const score =
    Number(baseScore || 0) +
    (gradePriority ? Number(gradeBonus || 0) : 0) +
    (hasPriorRejection ? Number(rejectionBonus || 0) : 0);
  return {
    gradePriority,
    hasPriorRejection,
    priorityScore: Math.round(score * 100) / 100,
  };
}
export function maskName(name = "") {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "Doğrulanmış Sahip";
  return parts.map((p) => p[0] + "***").join(" ");
}
export function sanitizeAudit(value = /** @type {unknown} */ ({})) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((v) => sanitizeAudit(v));
  if (typeof value === "object") {
    const out = /** @type {Record<string, unknown>} */ ({});
    for (const [k, v] of Object.entries(value)) {
      if (/pass|secret|token|cookie|auth|^qr$/i.test(k)) continue;
      out[k] = sanitizeAudit(v);
    }
    return out;
  }
  return value;
}
/**
 * @param {Buffer<ArrayBufferLike>} buf
 */
export function inspectZipSafety(
  buf,
  maxEntries = 500,
  maxUncompressed = 100 * 1024 * 1024,
  maxRatio = 100,
) {
  // Locate End of Central Directory (EOCD: 0x06054b50)
  const minPos = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return { ok: false, reason: "ZIP tamamlanmamış.", status: 415 };
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > maxEntries)
    return { ok: false, reason: "ZIP içinde çok fazla dosya var.", status: 422 };
  if (cdOffset + cdSize > buf.length)
    return { ok: false, reason: "ZIP dizini geçersiz.", status: 415 };

  let pos = cdOffset;
  let totalUncompressed = 0;
  let totalCompressed = 0;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50)
      return { ok: false, reason: "ZIP başlığı bozuk.", status: 415 };
    const compressed = buf.readUInt32LE(pos + 20);
    const uncompressed = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    if (pos + 46 + nameLen > buf.length)
      return { ok: false, reason: "ZIP dosya adı bozuk.", status: 415 };
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    if (
      name.includes("..") ||
      name.startsWith("/") ||
      name.startsWith("\\") ||
      /^[a-zA-Z]:/.test(name) ||
      name.includes("\0")
    ) {
      return {
        ok: false,
        reason: "ZIP içinde güvensiz dosya yolu (path traversal) engellendi.",
        status: 415,
      };
    }
    totalUncompressed += uncompressed;
    totalCompressed += compressed;
    if (totalUncompressed > maxUncompressed) {
      return {
        ok: false,
        reason: "ZIP açılmış boyutu güvenlik sınırını aşıyor.",
        status: 422,
      };
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  if (
    totalCompressed > 0 &&
    totalUncompressed / totalCompressed > maxRatio &&
    totalUncompressed > 1024 * 1024
  ) {
    return {
      ok: false,
      reason: "ZIP sıkıştırma oranı güvenlik sınırını aşıyor.",
      status: 422,
    };
  }
  return { ok: true, entries: totalEntries, totalUncompressed };
}
