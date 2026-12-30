import { endpoint } from "../endpoint";
import { record } from "../activity";
import { validDate } from "../personal";
import { currentUser } from "../auth";
import { db, read } from "../db";
import { tags, levels, states } from "../model";
export const dynamic = "force-dynamic";
async function handleGET() {
  const user = await currentUser();
  if (!user) return Response.json({}, { status: 401 });
  const sql = db(user.id);
  try {
    return Response.json({ ...read(sql), workspace: user.id });
  } finally {
    sql.close();
  }
}

const valid = (s: unknown, max: number): s is string =>
  typeof s === "string" && !!s.trim() && s.length <= max;
const index = (n: number, array: string[]) =>
  Number.isInteger(n) && n >= 0 && n < array.length;
async function handlePOST(req: Request) {
  const error = (message = "请检查输入内容", status = 400) =>
    Response.json({ message }, { status });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return error();
  const t = await req.json().catch(() => null);
  if (!t) return error();
  const user = await currentUser();
  if (!user || user.id !== t.workspace) return error("请重新登录", 401);
  const sql = db(user.id);
  try {
    return write(sql, t);
  } finally {
    sql.close();
  }
}
function write(
  sql: ReturnType<typeof db>,
  t: import("../model").Task & { action: string; name: string; note: string },
) {
  const error = (message = "请检查输入内容", status = 400) =>
    Response.json({ message }, { status });
  if (t.action === "project") {
    if (!valid(t.name, 30)) return error();
    sql.exec("BEGIN IMMEDIATE");
    const result = sql
      .prepare("INSERT OR IGNORE INTO projects(name) VALUES(?)")
      .run(t.name.trim());
    if (!result.changes) {
      sql.exec("ROLLBACK");
      return error("项目名已存在");
    }
    record(sql, "project");
    sql.exec("COMMIT");
    return Response.json({
      ...read(sql),
      created: Number(result.lastInsertRowid),
    });
  }
  if (!Number.isSafeInteger(t.id) || !Number.isSafeInteger(t.version))
    return error();
  sql.exec("BEGIN IMMEDIATE");
  try {
    if (
      t.id &&
      !sql
        .prepare(
          "SELECT id FROM tasks WHERE id=? AND version=? AND project IN (SELECT id FROM projects WHERE archived=0)",
        )
        .get(t.id, t.version)
    ) {
      sql.exec("ROLLBACK");
      return error("任务已被修改，请重新打开任务", 409);
    }
    if (t.action === "delete" && t.id) {
      sql.prepare("DELETE FROM tasks WHERE id=?").run(t.id);
    } else if (t.action === "save") {
      if (
        !valid(t.title, 80) ||
        (t.estimate !== undefined &&
          (!Number.isInteger(t.estimate) ||
            t.estimate < 0 ||
            t.estimate > 480)) ||
        typeof t.body !== "string" ||
        t.body.length > 2000 ||
        !index(t.status, states) ||
        !index(t.tag, tags) ||
        !index(t.priority, levels) ||
        ![0, 1, 2].includes(t.cover) ||
        !Number.isSafeInteger(t.project) ||
        !sql
          .prepare("SELECT id FROM projects WHERE id=? AND archived=0")
          .get(t.project) ||
        typeof t.due !== "string" ||
        (t.due && !validDate(t.due)) ||
        typeof t.note !== "string" ||
        t.note.length > 500
      ) {
        sql.exec("ROLLBACK");
        return error();
      }
      const fields = [
        t.title.trim(),
        t.body.trim(),
        0,
        t.tag,
        t.status,
        t.priority,
        t.due,
        t.cover,
        t.project,
        t.estimate ?? 0,
      ];
      const id =
        t.id ||
        sql
          .prepare(
            "INSERT INTO tasks(title,body,owner,tag,status,priority,due,cover,project,estimate) VALUES(?,?,?,?,?,?,?,?,?,?)",
          )
          .run(...fields).lastInsertRowid;
      if (t.id) {
        const updated = sql
          .prepare(
            "UPDATE tasks SET title=?,body=?,owner=?,tag=?,status=?,priority=?,due=?,cover=?,project=?,estimate=?,phase=CASE WHEN project=? THEN phase END,version=version+1 WHERE id=?",
          )
          .run(...fields, t.project, id);
        if (updated.changes !== 1)
          throw new Error("Task update was not applied");
      }
      if (t.note.trim())
        sql
          .prepare("INSERT INTO comments(task,text) VALUES(?,?)")
          .run(id, t.note.trim());
    } else {
      sql.exec("ROLLBACK");
      return error();
    }
    record(sql, t.action);
    sql.exec("COMMIT");
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
  return Response.json(read(sql));
}

export const GET = endpoint(handleGET);

export const POST = endpoint(handlePOST);
