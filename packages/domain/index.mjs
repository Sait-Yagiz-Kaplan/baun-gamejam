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
