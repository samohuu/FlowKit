import { mkdtempSync, readdirSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// Use a separate process so SQLite has released every file before cleanup on Windows.
const folder = mkdtempSync(join(tmpdir(), "flowkit-"));
try {
  const result = spawnSync(
    process.execPath,
    ["tests/serve.mjs", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        FLOW_DATA_DIR: folder,
        COOKIE_SECURE: "false",
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  for (const name of readdirSync(folder)) {
    if (
      /^(?:accounts|flow|[a-f0-9-]{36})\.db(?:-journal|-shm|-wal)?$/.test(name)
    )
      unlinkSync(join(folder, name));
  }
  rmdirSync(folder);
}
