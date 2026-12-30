import { endpoint } from "../../endpoint";
import { record } from "../../activity";
import { currentUser } from "../../auth";
import { db, read } from "../../db";
import { dayKey } from "../../personal";
import {
  type Choices,
  type UndoData,
  original,
  propose,
  taskStamp,
} from "../../reschedule";

async function handlePOST(req: Request) {
  const error = (message: string, status = 400) =>
    Response.json({ message }, { status });
  if (req.headers.get("content-type") !== "application/json")
    return error("请求格式错误");
  const v = await req.json().catch(() => null);
  const user = await currentUser();
  if (!user || user.id !== v?.workspace) return error("请重新登录", 401);
  const sql = db(user.id);
  try {
    sql.exec("BEGIN IMMEDIATE");
    const data = read(sql),
      project = data.projects.find((p) => p.id === v.id);
    const fail = (message: string, status = 400) => {
      sql.exec("ROLLBACK");
      return error(message, status);
    };
    if (!project || project.version !== v.version)
      return fail("项目已变化，请刷新页面后重试。", 409);
    const id = project.id;
    if (v.action === "rename") {
      if (typeof v.name !== "string" || !v.name.trim() || v.name.length > 30)
        return fail("项目名称需要 1 至 30 个字符。");
      if (
        !sql
          .prepare("UPDATE OR IGNORE projects SET name=? WHERE id=?")
          .run(v.name.trim(), id).changes
      )
        return fail("项目名称已存在。");
    } else if (v.action === "archive" || v.action === "restore") {
      const archive = v.action === "archive";
      if (archive && data.projects.filter((p) => !p.archived).length <= 1)
        return fail("请保留至少一个使用中的项目。");
      if (
        archive &&
        sql
          .prepare(
            "SELECT 1 FROM timer JOIN tasks ON timer.task=tasks.id WHERE tasks.project=? AND (timer.end>? OR timer.remaining>0)",
          )
          .get(id, Date.now())
      )
        return fail("该项目正在计时，请先结束专注。");
      sql
        .prepare("UPDATE projects SET archived=? WHERE id=?")
        .run(archive ? 1 : 0, id);
    } else if (v.action === "reflow" || v.action === "undo") {
      const plan = data.plans.find((p) => p.project === id);
      if (project.archived || !plan) return fail("请选择使用中的目标计划。");
      const tasks = data.tasks.filter((t) => t.project === id);
      if (taskStamp(tasks) !== v.stamp)
        return fail("预览后任务发生了变化，请刷新后重新检查日期。", 409);
      const update = sql.prepare(
        "UPDATE tasks SET due=?,version=version+1 WHERE id=? AND project=?",
      );
      const span = sql.prepare(
        "UPDATE plans SET start=?,days=?,minutes=?,weekdaysOnly=? WHERE project=?",
      );
      if (v.action === "reflow") {
        const next = propose(tasks, v as Choices, dayKey(), plan);
        if (typeof next === "string") return fail(next);
        if (
          !next.moves.length &&
          plan.minutes === next.budget &&
          Boolean(plan.weekdaysOnly) === v.weekdaysOnly
        )
          return fail("排期没有变化。");
        for (const move of next.moves) update.run(move.after, move.id, id);
        span.run(
          next.start,
          next.days,
          next.budget,
          Number(v.weekdaysOnly),
          id,
        );
        const stamp = taskStamp(
          read(sql).tasks.filter((t) => t.project === id),
        );
        sql
          .prepare(
            "INSERT OR REPLACE INTO reschedules(project,previous,snapshot) VALUES(?,?,?)",
          )
          .run(id, JSON.stringify(original(plan, next.moves)), stamp);
      } else {
        const history = sql
          .prepare("SELECT previous,snapshot FROM reschedules WHERE project=?")
          .get(id);
        if (!history || history.snapshot !== v.stamp)
          return fail("重排后任务已变更，无法安全撤销。请重新排期。", 409);
        const prev = JSON.parse(String(history.previous)) as UndoData;
        for (const move of prev.moves) update.run(move.before, move.id, id);
        span.run(
          prev.start,
          prev.days,
          prev.minutes,
          prev.weekdaysOnly ?? 0,
          id,
        );
        sql.prepare("DELETE FROM reschedules WHERE project=?").run(id);
      }
    } else return fail("未知操作");
    sql.prepare("UPDATE projects SET version=version+1 WHERE id=?").run(id);
    record(sql, v.action);
    const result = read(sql);
    sql.exec("COMMIT");
    return Response.json(result);
  } finally {
    sql.close();
  }
}

export const POST = endpoint(handlePOST);
