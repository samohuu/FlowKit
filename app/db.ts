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
    CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS plans(
      project INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
      goal TEXT NOT NULL, start TEXT NOT NULL, days INTEGER NOT NULL, minutes INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY AUTOINCREMENT, project INTEGER NOT NULL REFERENCES projects(id),
      title TEXT NOT NULL, body TEXT NOT NULL, owner INTEGER NOT NULL, tag INTEGER NOT NULL,
      status INTEGER NOT NULL, priority INTEGER NOT NULL, due TEXT NOT NULL,
      cover INTEGER DEFAULT 0, version INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, task INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
      text TEXT NOT NULL, time TEXT DEFAULT CURRENT_TIMESTAMP);
    BEGIN IMMEDIATE;`);
  try {
    initJournal(sql, workspace === "demo");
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
      .prepare("SELECT * FROM plans")
      .all()
      .map((row) => ({ ...row })) as Data["plans"],
    projects: sql
      .prepare("SELECT * FROM projects ORDER BY id")
      .all()
      .map((row) => ({ id: Number(row.id), name: String(row.name) })),
    tasks: tasks.map(
      ({ notes, ...row }) =>
        ({ ...row, comments: JSON.parse(String(notes)) }) as Task,
    ),
  };
}
