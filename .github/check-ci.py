"""Run from the checkout root. No credentials are generated or printed."""
from pathlib import Path
import subprocess

workflow = Path(".github/workflows/ci.yml").read_text(encoding="utf-8")
expected = r"""
          set +xv
          set -euo pipefail
          db=$(openssl rand -hex 24)
          printf '::add-mask::%s\n' "$db"
          demo=$(openssl rand -hex 24)
          printf '::add-mask::%s\n' "$demo"
          printf 'POSTGRES_PASSWORD=%s\nDEMO_PASSWORD=%s\nDEMO=1\n' "$db" "$demo" >> "$GITHUB_ENV"
"""


def safe(text):
    return (
        text.count(expected) == 1
        and text.count("GITHUB_ENV") == 1
        and text.count("::add-mask::") == 2
        and text.count("openssl rand") == 2
        and " logs --tail" not in text
        and "exec >/dev/null 2>&1" in text
        and "down >/dev/null 2>&1" in text
        and "pnpm test 2>&1 | sed -nE" in text
    )


if not safe(workflow):
    raise SystemExit("Unexpected credential registration or output handling")
lines = expected.splitlines(keepends=True)
for index in (4, 6):
    late = lines.copy()
    late.append(late.pop(index))
    if safe(workflow.replace(expected, "".join(late))):
        raise SystemExit("Accepted late mask")

private = """
.env .env.production sub/.env.local .aws/credentials sub/.aws/credentials
id_rsa sub/id_ed25519 id_ecdsa_sk id_custom .ssh/id_custom.pem id_test.key
test.pfx test.p12 test.ppk test.jks test.keystore test.pem test.key
local.db local.db-wal local.sqlite local.sqlite3 local.sqlite-shm local.sqlite3-wal
local.dump foo.dump.sql dump.sql dump_1.sql backup.sql backup-1.zip
dumps/example.sql backups/local.zip local-backups/site.tar.gz data.sql.gz
test.bak .local/site.zip .pgpass credentials.json .docker/config.json
playwright/.auth/user.json storageState.json .netrc .htpasswd
""".split()
visible = """
.env.example sub/.env.example app/id_helper.ts lib/id_generator.mjs
db/003.sql db/schema.sql sample.zip guide.pdf reports/new.png
""".split()
visible += subprocess.check_output(["git", "ls-files"], text=True).splitlines()
result = subprocess.run(
    ["git", "check-ignore", "--no-index", "--stdin"],
    input=("\n".join(private + visible) + "\n").encode(), capture_output=True, check=True
)
if set(result.stdout.decode().splitlines()) != set(private):
    raise SystemExit("Review ignore policy")
print(f"Mask order OK, 2 negative controls, {len(private)} ignored, {len(visible)} visible")
