import { join } from "node:path";
import { initJournal } from "./journal";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import type { Data, Task } from "./model";

export function db(workspace: string) {
  const dir = process.env.FLOW_DATA_DIR || "data";
  mkdirSync(dir, { recursive: true });
  const sql = new DatabaseSync(
    join(dir, workspace === "demo" ? "flow.db" : workspace + ".db"),
  );
  sql.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, label TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS plans(
      project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
      goal TEXT NOT NULL, start TEXT NOT NULL, days INTEGER NOT NULL, minutes INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY AUTOINCREMENT, project INTEGER NOT NULL REFERENCES projects(id),
      title TEXT NOT NULL, body TEXT NOT NULL, owner INTEGER NOT NULL, tag INTEGER NOT NULL,
      status INTEGER NOT NULL, priority INTEGER NOT NULL, due TEXT NOT NULL,
      cover INTEGER DEFAULT 0, version INTEGER DEFAULT 1,estimate INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, task INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
      text TEXT NOT NULL, time TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS comments_by_task ON comments(task,id);
    CREATE INDEX IF NOT EXISTS tasks_by_project ON tasks(project,due);
    CREATE TABLE IF NOT EXISTS reschedules(
      project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, previous TEXT NOT NULL, snapshot TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS invalidate_after_insert AFTER INSERT ON tasks
      BEGIN DELETE FROM reschedules WHERE project=new.project; END;
    CREATE TRIGGER IF NOT EXISTS invalidate_after_delete AFTER DELETE ON tasks
      BEGIN DELETE FROM reschedules WHERE project=old.project; END;
    CREATE TRIGGER IF NOT EXISTS invalidate_after_change AFTER UPDATE OF version,project ON tasks
      BEGIN DELETE FROM reschedules WHERE project IN (old.project,new.project); END;
    BEGIN IMMEDIATE;`);
  try {
    initJournal(sql, workspace === "demo");
    // Upgrade old workspaces in the same transaction as initialization.
    if (
      !sql
        .prepare(
          "SELECT 1 FROM pragma_table_info('projects') WHERE name='archived'",
        )
        .get()
    ) {
      sql.exec(
        "ALTER TABLE projects ADD COLUMN archived INTEGER NOT NULL DEFAULT 0; ALTER TABLE projects ADD COLUMN version INTEGER NOT NULL DEFAULT 1;",
      );
    }
    if (
      !sql
        .prepare(
          "SELECT 1 FROM pragma_table_info('tasks') WHERE name='estimate'",
        )
        .get()
    ) {
      sql.exec(
        "ALTER TABLE tasks ADD COLUMN estimate INTEGER NOT NULL DEFAULT 0",
      );
      const migrate = sql.prepare(
        "UPDATE tasks SET estimate=?,body=? WHERE id=?",
      );
      for (const row of sql
        .prepare(
          "SELECT id,body FROM tasks WHERE project IN (SELECT project FROM plans)",
        )
        .all()) {
        const body = String(row.body);
        const prefix = body.match(/^预计 (\d+) 分钟 · 第 \d+ 天\n/);
        if (prefix)
          migrate.run(+prefix[1], body.slice(prefix[0].length), row.id);
      }
    }
    if (
      !sql
        .prepare(
          "SELECT 1 FROM pragma_table_info('plans') WHERE name='weekdaysOnly'",
        )
        .get()
    ) {
      sql.exec(
        "ALTER TABLE plans ADD COLUMN weekdaysOnly INTEGER NOT NULL DEFAULT 0",
      );
    }
    if (
      !sql
        .prepare("SELECT 1 FROM pragma_table_info('tasks') WHERE name='phase'")
        .get()
    ) {
      sql.exec("ALTER TABLE tasks ADD COLUMN phase INTEGER");
    }
    if (!sql.prepare("SELECT id FROM projects LIMIT 1").get())
      sql.exec(
        "INSERT INTO projects(name) VALUES('个人计划'),('学习提升'),('日常生活')",
      );
    sql.exec("COMMIT");
    return sql;
  } catch (e) {
    sql.exec("ROLLBACK");
    sql.close();
    throw e;
  }
}

export function read(sql: DatabaseSync): Data {
  const tasks = sql
    .prepare(
      `SELECT t.*, COALESCE((SELECT json_group_array(json_object('text',text,'time',time) ORDER BY id)
    FROM comments WHERE task=t.id),'[]') AS notes FROM tasks t ORDER BY t.id`,
    )
    .all();
  return {
    plans: sql
      .prepare(
        "SELECT plans.*,EXISTS(SELECT 1 FROM reschedules r WHERE r.project=plans.project) canUndo FROM plans",
      )
      .all()
      .map((row) => ({ ...row })) as Data["plans"],
    projects: sql
      .prepare("SELECT * FROM projects ORDER BY id")
      .all()
      .map((row) => ({ ...row })) as Data["projects"],
    tasks: tasks.map(
      ({ notes, ...row }) =>
        ({ ...row, comments: JSON.parse(String(notes)) }) as Task,
    ),
  };
}
