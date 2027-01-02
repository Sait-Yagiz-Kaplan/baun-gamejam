export type GitHubSummary = {
  status: "ok" | "offline_skipped" | "invalid_url" | "unavailable";
  degraded: boolean;
  kind?: "user" | "repo";
  target?: string;
  data?: Record<string, unknown>;
  error?: string;
  checkedAt: string;
};

export function parseGitHubTarget(rawUrl: string): {
  kind: "user" | "repo";
  owner: string;
  repo?: string;
} | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!["github.com", "www.github.com"].includes(host)) return null;
    const parts = parsed.pathname
      .split("/")
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) return null;
    const owner = parts[0];
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(owner)) return null;
    if (parts.length === 1) return { kind: "user", owner };
    const repo = parts[1].replace(/\.git$/i, "");
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(repo)) return null;
    return { kind: "repo", owner, repo };
  } catch {
    return null;
  }
}

export async function fetchGitHubSummary(
  rawUrl: string,
  options: { apiBase?: string; timeoutMs?: number } = {},
): Promise<GitHubSummary> {
  const checkedAt = new Date().toISOString();
  const parsed = parseGitHubTarget(rawUrl);
  if (!parsed) {
    return {
      status: "invalid_url",
      degraded: false,
      error: "Geçerli bir github.com kullanıcı veya depo bağlantısı değil.",
      checkedAt,
    };
  }
  const apiBase = (
    options.apiBase !== undefined
      ? options.apiBase
      : process.env.GITHUB_API_BASE || ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!apiBase || apiBase === "disabled") {
    return {
      status: "offline_skipped",
      degraded: true,
      kind: parsed.kind,
      target:
        parsed.kind === "repo"
          ? `${parsed.owner}/${parsed.repo}`
          : parsed.owner,
      error: "GitHub API çevrimdışı/devre dışı; manuel bağlantı incelemesi kullanılıyor.",
      checkedAt,
    };
  }

  const endpoint =
    parsed.kind === "repo"
      ? `${apiBase}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo!)}`
      : `${apiBase}/users/${encodeURIComponent(parsed.owner)}`;

  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 2500, 300), 5000);
  try {
    const res = await fetch(endpoint, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "BAUN-GameJam-Platform",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        status: "unavailable",
        degraded: true,
        kind: parsed.kind,
        target:
          parsed.kind === "repo"
            ? `${parsed.owner}/${parsed.repo}`
            : parsed.owner,
        error: `GitHub API HTTP ${res.status}`,
        checkedAt,
      };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const summaryData =
      parsed.kind === "repo"
        ? {
            fullName: json.full_name,
            language: json.language || null,
            stars: Number(json.stargazers_count || 0),
            forks: Number(json.forks_count || 0),
            pushedAt: json.pushed_at || null,
            defaultBranch: json.default_branch || null,
          }
        : {
            login: json.login,
            publicRepos: Number(json.public_repos || 0),
            followers: Number(json.followers || 0),
            createdAt: json.created_at || null,
          };
    return {
      status: "ok",
      degraded: false,
      kind: parsed.kind,
      target:
        parsed.kind === "repo"
          ? `${parsed.owner}/${parsed.repo}`
          : parsed.owner,
      data: summaryData,
      checkedAt,
    };
  } catch (err) {
    return {
      status: "unavailable",
      degraded: true,
      kind: parsed.kind,
      target:
        parsed.kind === "repo"
          ? `${parsed.owner}/${parsed.repo}`
          : parsed.owner,
      error: String((err as Error)?.name || "NetworkError"),
      checkedAt,
    };
  }
}
