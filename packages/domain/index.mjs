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
