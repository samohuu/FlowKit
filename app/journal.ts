import { stageIndex } from "./templates";
import { validSpan, validSteps, isJob } from "./goal-plan";
import type { DatabaseSync } from "node:sqlite";
import { dayKey, durations, validDate, shift, type Journal } from "./personal";

export function initJournal(sql: DatabaseSync, demo: boolean) {
  if (
    sql
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='timer'",
      )
      .get()
  ) {
    if (
      !sql
        .prepare("SELECT 1 FROM pragma_table_info('timer') WHERE name='task'")
        .get()
    ) {
      sql.exec(
        "ALTER TABLE timer ADD COLUMN task INTEGER REFERENCES tasks(id) ON DELETE SET NULL;ALTER TABLE focus ADD COLUMN task INTEGER REFERENCES tasks(id) ON DELETE SET NULL;",
      );
    }
    return;
  }
  sql.exec(`
 ALTER TABLE tasks ADD COLUMN finished TEXT;
 CREATE TRIGGER mark_done AFTER UPDATE OF status ON tasks WHEN old.status<>new.status BEGIN
 UPDATE tasks SET finished=CASE WHEN new.status=3 THEN date('now','+8 hours') END WHERE id=new.id; END;
 CREATE TRIGGER add_done AFTER INSERT ON tasks WHEN new.status=3 BEGIN
 UPDATE tasks SET finished=date('now','+8 hours') WHERE id=new.id; END;
 CREATE TABLE habits(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
 CREATE TABLE checks(habit INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,day TEXT NOT NULL, PRIMARY KEY(habit,day));
 CREATE TABLE notes(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,body TEXT NOT NULL,updated INTEGER NOT NULL,version INTEGER DEFAULT 1);
 CREATE TABLE focus(day TEXT NOT NULL,minutes INTEGER NOT NULL,task INTEGER REFERENCES tasks(id) ON DELETE SET NULL);
 CREATE TABLE timer(id INTEGER PRIMARY KEY,duration INTEGER,end INTEGER,remaining INTEGER,revision INTEGER,task INTEGER REFERENCES tasks(id) ON DELETE SET NULL);
 INSERT INTO timer VALUES(1,25,0,0,0,NULL);
 INSERT INTO habits(name) VALUES ('阅读 20 分钟'),('运动 30 分钟'),('写一篇日记');`);
  if (!demo) return;
  const fresh = !sql.prepare("SELECT 1 FROM projects LIMIT 1").get();
  const projects = ["学习计划", "求职准备", "日常生活"].map((name) => {
    sql.prepare("INSERT OR IGNORE INTO projects(name) VALUES(?)").run(name);
    return sql.prepare("SELECT id FROM projects WHERE name=?").get(name)!.id;
  });
  const sample: [number, string, number, number, number, number][] = [
    [0, "完成 Internet 应用开发课程作业", 6, 2, 0, 1],
    [1, "整理简历中的项目经历", 7, 1, 0, 0],
    [0, "复习数据库事务与索引", 6, 1, 0, 0],
    [2, "傍晚去公园慢跑", 8, 0, 0, 0],
    [0, "读完《深入浅出 Node.js》第三章", 6, 0, 0, 3],
    [1, "模拟一次技术面试", 7, 2, 1, 0],
    [2, "整理本周的读书笔记", 9, 1, 2, 0],
    [0, "提交课程演示视频", 6, 2, 3, 0],
  ];
  for (const [p, title, tag, priority, days, status] of sample)
    sql
      .prepare(
        "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due) VALUES(?,?,'',0,?,?,?,?)",
      )
      .run(projects[p], title, tag, status, priority, shift(dayKey(), days));
  if (!fresh) return;
  // Only seed a new shared demo. Registered accounts and old workspaces stay untouched.
  const mark = sql.prepare("INSERT INTO checks(habit,day) VALUES(?,?)");
  const focus = sql.prepare(
    "INSERT INTO focus(day,minutes,task) VALUES(?,?,?)",
  );
  const add = sql.prepare(
    "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due,estimate) VALUES(?,?,'演示记录',0,?,3,1,?,30)",
  );
  const today = dayKey();
  for (let i = 364; i > 0; i--) {
    const d = shift(today, -i);
    if ((i * 17 + Math.floor(i / 11)) % 13 < (i > 250 ? 9 : i > 130 ? 6 : 3))
      continue;
    mark.run(1, d);
    if (i % 3 === 0) mark.run(2, d);
    if (i % 7 < 3) mark.run(3, d);
    if (i > 30) continue;
    const p = i % 5 === 0 ? 2 : i % 2;
    const title =
      ["数据库练习", "模拟面试", "整理阅读笔记"][p] +
      " · 第 " +
      (31 - i) +
      " 天";
    const t = add.run(projects[p], title, 6 + p, d).lastInsertRowid;
    sql.prepare("UPDATE tasks SET finished=? WHERE id=?").run(d, t);
    focus.run(d, [15, 25, 45, 60][i % 4], t);
    if ([4, 10, 14, 22, 29].includes(i))
      sql
        .prepare(
          "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due,estimate) VALUES(?,?,'演示记录',0,6,0,0,?,25)",
        )
        .run(projects[0], "复查第 " + (31 - i) + " 天的练习", d);
  }
}

type Timer = Journal["timer"];
function timer(sql: DatabaseSync) {
  return sql
    .prepare(
      "SELECT duration,end,remaining,revision,task FROM timer WHERE id=1",
    )
    .get() as Timer;
}
// Call inside a write transaction. Only one request can settle a finished interval.
export function settle(sql: DatabaseSync, now: number) {
  const t = timer(sql);
  if (t.end && t.end <= now) {
    sql
      .prepare("INSERT INTO focus(day,minutes,task) VALUES(?,?,?)")
      .run(dayKey(t.end), t.duration, t.task);
    sql.exec(
      "UPDATE timer SET end=0,remaining=0,task=NULL,revision=revision+1",
    );
  }
}
export function snapshot(sql: DatabaseSync, now: number): Journal {
  const rows = sql.prepare("SELECT * FROM checks ORDER BY day DESC").all();
  return {
    today: dayKey(now),
    now,
    ai: Boolean(
      process.env.FLOW_AI_URL &&
      process.env.FLOW_AI_MODEL &&
      process.env.FLOW_AI_KEY,
    ),
    habits: sql
      .prepare("SELECT * FROM habits ORDER BY id")
      .all()
      .map((h) => ({
        id: Number(h.id),
        name: String(h.name),
        days: rows.filter((c) => c.habit === h.id).map((c) => String(c.day)),
      })),
    notes: sql
      .prepare("SELECT * FROM notes ORDER BY updated DESC")
      .all()
      .map((row) => ({ ...row })) as Journal["notes"],
    focus: sql
      .prepare("SELECT day,sum(minutes) minutes FROM focus GROUP BY day")
      .all()
      .map((row) => ({ ...row })) as Journal["focus"],
    allocations: sql
      .prepare(
        "SELECT day,task,sum(minutes) minutes FROM focus GROUP BY day,task",
      )
      .all()
      .map((row) => ({
        day: String(row.day),
        task: row.task == null ? null : Number(row.task),
        minutes: Number(row.minutes),
      })),
    timer: { ...timer(sql) },
  };
}
const text = (x: unknown, n: number): x is string =>
  typeof x === "string" && x.trim().length > 0 && x.length <= n;
const int = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x);
export function change(
  sql: DatabaseSync,
  v: Record<string, unknown>,
  now: number,
) {
  const { action, id, name, day, revision } = v;
  const invalid = "请检查输入内容",
    stale = "数据已更新，请刷新后重试";
  switch (action) {
    case "habit":
      if (!text(name, 32)) return invalid;
      if (
        !sql
          .prepare("INSERT OR IGNORE INTO habits(name) VALUES(?)")
          .run(name.trim()).changes
      )
        return "该习惯已存在";
      break;
    case "dropHabit":
      if (!int(id)) return invalid;
      sql.prepare("DELETE FROM habits WHERE id=?").run(id);
      break;
    case "check":
      if (
        !int(id) ||
        !validDate(day) ||
        day > dayKey(now) ||
        typeof v.done !== "boolean" ||
        !sql.prepare("SELECT id FROM habits WHERE id=?").get(id)
      )
        return invalid;
      sql
        .prepare(
          v.done
            ? "INSERT OR IGNORE INTO checks VALUES(?,?)"
            : "DELETE FROM checks WHERE habit=? AND day=?",
        )
        .run(id, day);
      break;
    case "note":
      if (
        !text(name, 80) ||
        typeof v.body !== "string" ||
        v.body.length > 20000 ||
        !int(id) ||
        !int(revision)
      )
        return invalid;
      if (!id)
        sql
          .prepare("INSERT INTO notes(title,body,updated) VALUES(?,?,?)")
          .run(name.trim(), v.body, now);
      else if (
        !sql
          .prepare(
            "UPDATE notes SET title=?,body=?,updated=?,version=version+1 WHERE id=? AND version=?",
          )
          .run(name.trim(), v.body, now, id, revision).changes
      )
        return stale;
      break;
    case "dropNote":
      if (!int(id) || !int(revision)) return invalid;
      if (
        !sql
          .prepare("DELETE FROM notes WHERE id=? AND version=?")
          .run(id, revision).changes
      )
        return stale;
      break;
    case "timer": {
      const t = timer(sql);
      if (revision !== t.revision) return stale;
      if (
        v.mode === "start" &&
        !t.end &&
        int(v.duration) &&
        durations.includes(v.duration)
      ) {
        const task = t.remaining ? t.task : (v.task ?? null);
        if (
          task !== null &&
          (!int(task) ||
            !sql
              .prepare(
                "SELECT id FROM tasks WHERE id=? AND project IN (SELECT id FROM projects WHERE archived=0)",
              )
              .get(task))
        )
          return invalid;
        const duration = t.remaining ? t.duration : v.duration;
        sql
          .prepare(
            "UPDATE timer SET duration=?,end=?,remaining=0,task=?,revision=revision+1",
          )
          .run(duration, now + (t.remaining || duration * 60000), task);
      } else if (v.mode === "pause" && t.end)
        sql
          .prepare("UPDATE timer SET remaining=?,end=0,revision=revision+1")
          .run(t.end - now);
      else if (v.mode === "reset")
        sql.exec(
          "UPDATE timer SET end=0,remaining=0,task=NULL,revision=revision+1",
        );
      else return invalid;
      break;
    }
    case "schedule": {
      const { goal, rows, minutes, days } = v;
      if (
        !text(goal, 500) ||
        !text(name, 30) ||
        !validDate(day) ||
        !int(days) ||
        !int(minutes) ||
        !validSpan(day, days, minutes) ||
        !validSteps(rows, days, minutes)
      )
        return invalid;
      const insert = sql
        .prepare("INSERT OR IGNORE INTO projects(name) VALUES(?)")
        .run(name.trim());
      if (!insert.changes)
        return "已有同名项目，请更换计划名，或检查是否已经导入。";
      const project = Number(insert.lastInsertRowid);
      sql
        .prepare(
          "INSERT INTO plans(project,goal,start,days,minutes) VALUES(?,?,?,?,?)",
        )
        .run(project, goal.trim(), day, days, minutes);
      const add = sql.prepare(
        "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due,estimate,phase) VALUES(?,?,?,0,?,0,?,?,?,?)",
      );
      for (const [i, steps] of rows.entries()) {
        for (const step of steps) {
          add.run(
            project,
            step.title.trim(),
            step.detail.trim(),
            isJob(goal) ? 7 : /阅读习惯|读完|读书/.test(goal) ? 9 : 6,
            step === steps[Math.floor(steps.length / 2)] ? 2 : 1,
            shift(day, i),
            step.minutes,
            stageIndex(i, days),
          );
        }
      }
      break;
    }
    case "batch": {
      if (
        !int(v.project) ||
        !sql
          .prepare("SELECT id FROM projects WHERE id=? AND archived=0")
          .get(v.project) ||
        !Array.isArray(v.items) ||
        !v.items.length ||
        v.items.length > 30 ||
        v.items.some((x) => !text(x, 80)) ||
        !validDate(day) ||
        !int(v.interval) ||
        v.interval < 0 ||
        v.interval > 30 ||
        !validDate(shift(day, v.interval * (v.items.length - 1)))
      )
        return invalid;
      const add = sql.prepare(
        "INSERT INTO tasks(project,title,body,owner,tag,status,priority,due) VALUES(?,?,'',0,6,0,1,?)",
      );
      for (const [i, item] of v.items.entries())
        add.run(v.project, item.trim(), shift(day, i * v.interval));
      break;
    }
    default:
      return invalid;
  }
}
