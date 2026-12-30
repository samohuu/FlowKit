import { DatabaseSync, backup } from "node:sqlite";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const dbName =
  /^(?:accounts|flow|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\.db$/;
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
export async function snapshot(source, dest, restore = false) {
  const files = readdirSync(source)
    .filter((n) => dbName.test(n))
    .sort();
  if (!files.includes("accounts.db")) throw Error("缺少账号库，请检查数据目录");
  if (restore) {
    const manifest = JSON.parse(
      readFileSync(join(source, "manifest.json"), "utf8"),
    );
    if (
      manifest.format !== "FlowKit-SQLite-v1" ||
      JSON.stringify(files) !==
        JSON.stringify(Object.keys(manifest.files).sort())
    )
      throw Error("备份清单不完整");
    for (const name of files)
      if (hash(join(source, name)) !== manifest.files[name])
        throw Error("文件校验失败 " + name);
  }
  // Always create a new directory. Never replace a live workspace.
  mkdirSync(dest, { mode: 0o700 });
  const digests = {};
  for (const name of files) {
    const path = join(source, name),
      target = join(dest, name);
    if (!lstatSync(path).isFile()) throw Error("无效的数据库文件");
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      await backup(db, target);
    } finally {
      db.close();
    }
    const copy = new DatabaseSync(target);
    try {
      if (
        copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
        copy.prepare("PRAGMA foreign_key_check").get()
      )
        throw Error("数据库完整性检查失败 " + name);
      if (name === "accounts.db")
        copy.exec(
          "PRAGMA secure_delete=ON; DELETE FROM sessions; DELETE FROM attempts; VACUUM;",
        );
    } finally {
      copy.close();
    }
    digests[name] = hash(target);
  }
  if (!restore)
    writeFileSync(
      join(dest, "manifest.json"),
      JSON.stringify(
        {
          format: "FlowKit-SQLite-v1",
          created: new Date().toISOString(),
          files: digests,
        },
        null,
        2,
      ),
      { mode: 0o600, flag: "wx" },
    );
  return files.length;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [mode, input, output] = process.argv.slice(2);
  const restoring = mode === "restore";
  if (restoring && (!input || !output))
    throw Error("npm run restore -- <备份目录> <新的数据目录>");
  if (!restoring && mode !== "backup") throw Error("请选择 backup 或 restore");
  const root = resolve("backups");
  if (!restoring) mkdirSync(root, { recursive: true, mode: 0o700 });
  const target = restoring
    ? resolve(output)
    : join(root, new Date().toISOString().replace(/[:.]/g, "-"));
  const source = restoring
    ? resolve(input)
    : resolve(process.env.FLOW_DATA_DIR || "data");
  const count = await snapshot(source, target, restoring);
  console.log(
    restoring
      ? "已恢复到新目录，使用 FLOW_DATA_DIR 指向此目录并重新登录"
      : "已完成备份，请妥善保管",
    target,
    count + " 个数据库",
  );
}
