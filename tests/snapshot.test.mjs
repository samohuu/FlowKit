import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshot } from "../scripts/snapshot.mjs";
test("备份恢复到新目录，保留任务并清除会话，拒绝篡改和覆盖", async (t) => {
  const source = mkdtempSync(join(tmpdir(), "flowkit-snapshot-"));
  t.after(() => rmSync(source, { recursive: true, force: true }));
  const copy = join(source, "backup"),
    target = join(source, "restored");
  const accounts = new DatabaseSync(join(source, "accounts.db"));
  accounts.exec(
    "CREATE TABLE sessions(id); INSERT INTO sessions VALUES(1); CREATE TABLE attempts(id); CREATE TABLE users(id); INSERT INTO users VALUES(33)",
  );
  accounts.close();
  const db = new DatabaseSync(join(source, "flow.db"));
  db.exec("CREATE TABLE tasks(title);INSERT INTO tasks VALUES('测试')");
  db.close();
  assert.equal(await snapshot(source, copy), 2);
  assert.equal(await snapshot(copy, target, true), 2);
  const value = (folder, file, query) => {
    const d = new DatabaseSync(join(folder, file), { readOnly: true });
    try {
      return d.prepare(query).get().v;
    } finally {
      d.close();
    }
  };
  assert.equal(
    value(target, "accounts.db", "SELECT count(*) v FROM sessions"),
    0,
  );
  assert.equal(
    value(source, "accounts.db", "SELECT count(*) v FROM sessions"),
    1,
  );
  assert.equal(value(target, "accounts.db", "SELECT id v FROM users"), 33);
  assert.equal(value(target, "flow.db", "SELECT title v FROM tasks"), "测试");
  await assert.rejects(snapshot(copy, target, true), /EEXIST/);
  writeFileSync(join(copy, "flow.db"), "broken");
  await assert.rejects(snapshot(copy, join(source, "new"), true), /校验失败/);
});
