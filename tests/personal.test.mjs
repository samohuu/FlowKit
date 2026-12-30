import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
const base = process.env.TEST_URL;
const folder = process.env.FLOW_DATA_DIR;
const isolated =
  base?.startsWith("http://127.0.0.1:") &&
  folder?.startsWith(join(tmpdir(), "flowkit-"));
const run = isolated ? test : test.skip;
const post = (path, payload, cookie = "") =>
  fetch(base + "/api" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify(payload),
  });
async function account() {
  const email = crypto.randomUUID() + "@example.test",
    password = crypto.randomUUID();
  const res = await post("/auth", {
    action: "register",
    name: "临时测试",
    email,
    password,
  });
  assert.ok(res.ok);
  const { id: workspace } = await res.json();
  const cookie = res.headers.get("set-cookie").split(";")[0];
  return {
    workspace,
    cookie,
    email,
    password,
    send: (path, payload) => post(path, { workspace, ...payload }, cookie),
  };
}
async function assertDashboard(cookie) {
  const response = await fetch(base + "/", { headers: { cookie } });
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.match(page, /今日计划/);
  assert.doesNotMatch(page, /__next_error__/);
}
run("账号之间隔离，旧标签页不能跨账号写入", async () => {
  const a = await account(),
    b = await account();
  const note = {
    action: "note",
    name: "我的内容",
    id: 0,
    revision: 0,
    body: "aaa",
  };
  assert.ok((await a.send("/personal", note)).ok);
  assert.equal(
    (await b.send("/personal", { ...note, workspace: a.workspace })).status,
    401,
  );
  const read = async (user) =>
    (
      await (
        await fetch(base + "/api/personal", {
          headers: { cookie: user.cookie },
        })
      ).json()
    ).journal;
  assert.equal((await read(b)).notes.length, 0);
  assert.equal((await read(a)).notes.length, 1);
  await assertDashboard(a.cookie);
  const session = await post("/auth", {
    action: "login",
    email: a.email,
    password: a.password,
  });
  assert.ok(session.ok);
  assert.match(session.headers.get("set-cookie"), /HttpOnly/i);
});
run("独立计时，暂停恢复不换任务，并发结算去重，任务删除保留时长", async () => {
  const a = await account();
  const change = (v) => a.send("/personal", v);
  const result = await change({
    action: "batch",
    project: 1,
    day: "2026-12-19",
    interval: 1,
    items: ["专注任务"],
  });
  const t = (await result.json()).data.tasks[0];
  const input = {
    action: "timer",
    mode: "start",
    duration: 25,
    task: t.id,
    revision: 0,
  };
  assert.equal((await change({ ...input, task: -1 })).status, 400);
  assert.ok((await change(input)).ok);
  assert.equal((await change(input)).status, 400);
  assert.ok((await change({ ...input, mode: "pause", revision: 1 })).ok);
  const resumed = await change({
    ...input,
    task: null,
    duration: 1,
    revision: 2,
  });
  const { timer } = (await resumed.json()).journal;
  assert.equal(timer.duration, 25);
  assert.equal(timer.task, t.id);
  // Advance the isolated timer to a known instant across the UTC date boundary.
  assert.match(a.workspace, /^[a-f0-9-]{36}$/);
  const sql = new DatabaseSync(join(folder, a.workspace + ".db"), {
    open: true,
  });
  try {
    sql
      .prepare("UPDATE timer SET end=?")
      .run(Date.parse("2025-01-01T16:30:00Z"));
  } finally {
    sql.close();
  }
  async function read() {
    return (
      await (
        await fetch(base + "/api/personal", { headers: { cookie: a.cookie } })
      ).json()
    ).journal;
  }
  for (const j of await Promise.all(Array.from({ length: 5 }, read))) {
    assert.deepEqual(j.allocations, [
      { day: "2025-01-02", task: t.id, minutes: 25 },
    ]);
    assert.equal(j.timer.end, 0);
  }
  await assertDashboard(a.cookie);
  assert.ok((await a.send("", { ...t, action: "delete" })).ok);
  assert.deepEqual((await read()).allocations, [
    { day: "2025-01-02", task: null, minutes: 25 },
  ]);
});
run("模型接口处理合法与异常响应，拒绝演示账号", async () => {
  const a = await account();
  const ask = (text, mode = "plan") => a.send("/assist", { text, mode });
  assert.equal(
    (await (await ask("测试目标")).json()).content,
    "先阅读\n再练习",
  );
  assert.equal(
    (await (await ask("本周记录", "report")).json()).content,
    "模拟周报",
  );
  assert.equal((await ask("非法回复")).status, 502);
  const demo = await post("/auth", { action: "demo" });
  assert.equal(
    (
      await post(
        "/assist",
        { workspace: "demo", text: "测试目标", mode: "plan" },
        demo.headers.get("set-cookie").split(";")[0],
      )
    ).status,
    403,
  );
});
run("短时间重复登录触发频率限制", async () => {
  const a = await account();
  const login = () =>
    post("/auth", { action: "login", email: a.email, password: a.password });
  for (let i = 0; i < 8; i++) assert.ok((await login()).ok);
  const limited = await login();
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("Retry-After")) > 0);
});

run(
  "一句目标生成 30 天的日程，预览不写入，跨月保存且重复提交不重复建项目",
  async () => {
    const a = await account();
    const input = {
      mode: "daily",
      text: "30天内找到一份后端开发实习",
      day: "2028-02-15",
      days: 30,
      minutes: 120,
    };
    const { rows } = await (await a.send("/assist", input)).json();
    assert.equal(rows.length, 30);
    assert.equal(rows.flat().length, 90);
    assert.match(rows[0][0].title, /后端开发/);
    assert.equal(new Set(rows.flat().map((t) => t.title)).size, 90);
    for (const day of rows)
      assert.equal(
        day.reduce((n, t) => n + t.minutes, 0),
        120,
      );
    const read = async () =>
      (await fetch(base + "/api", { headers: { cookie: a.cookie } })).json();
    const before = await read();
    const schedule = {
      ...input,
      goal: input.text,
      action: "schedule",
      name: "后端实习",
      rows,
    };
    assert.equal(
      (await a.send("/personal", { ...schedule, minutes: 80 })).status,
      400,
    );
    assert.equal(
      (await a.send("/personal", { ...schedule, days: 31 })).status,
      400,
    );
    assert.deepEqual(await read(), before);
    rows[29][2].title = "回顾本月的实际结果";
    const responses = await Promise.all([
      a.send("/personal", schedule),
      a.send("/personal", schedule),
    ]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
    const data = await read();
    assert.equal(data.projects.length, before.projects.length + 1);
    assert.equal(data.plans.length, 1);
    assert.equal(data.tasks.length, 90);
    assert.equal(data.tasks.at(-1).title, rows[29][2].title);
    assert.equal(data.tasks.at(-1).due, "2028-03-15");
    assert.equal(new Set(data.tasks.map((t) => t.due)).size, 30);
    assert.ok(data.tasks.every((t) => t.project === data.plans[0].project));
    await assertDashboard(a.cookie);
  },
);
run("目标规划支持演示账号、短时学习和定制计划，校验模型天数", async () => {
  const a = await account();
  const input = {
    mode: "daily",
    text: "一周入门 Spring Boot",
    day: "2028-02-29",
    days: 7,
    minutes: 30,
  };
  const demo = await post("/auth", { action: "demo" });
  const cookie = demo.headers.get("set-cookie").split(";")[0];
  const { rows } = await (
    await post("/assist", { ...input, workspace: "demo" }, cookie)
  ).json();
  assert.equal(rows.length, 7);
  assert.equal(rows[0].length, 1);
  assert.match(rows[0][0].title, /Spring/);
  assert.equal(
    (await post("/assist", { ...input, ai: true, workspace: "demo" }, cookie))
      .status,
    403,
  );
  const ai = { ...input, text: "定制计划", days: 1, minutes: 90, ai: true };
  const result = await (await a.send("/assist", ai)).json();
  assert.deepEqual(
    result.rows[0].map((t) => t.minutes),
    [22, 46, 22],
  );
  assert.equal((await a.send("/assist", { ...ai, days: 2 })).status, 502);
  assert.equal((await a.send("/assist", { ...input, days: 91 })).status, 400);
});

run("剩余任务按工作日重排，预算约束、撤销与版本冲突", async () => {
  const a = await account();
  const days = 3,
    minutes = 120,
    day = "2099-01-01";
  const goal = "学习 React";
  const { rows } = await (
    await a.send("/assist", { mode: "daily", text: goal, days, minutes, day })
  ).json();
  const result = await (
    await a.send("/personal", {
      action: "schedule",
      goal,
      name: goal,
      rows,
      day,
      days,
      minutes,
    })
  ).json();
  const id = result.created;
  const current = async () =>
    await (
      await fetch(base + "/api", { headers: { cookie: a.cookie } })
    ).json();
  const mark = async (t) =>
    a.send("", { ...t, action: "save", status: 3, note: "" });
  const res = await mark(result.data.tasks[0]);
  assert.ok(res.ok);
  const before = await current();
  const command = (data, action, extra = {}) =>
    a.send("/projects", {
      action,
      id,
      version: data.projects.find((p) => p.id === id).version,
      stamp: JSON.stringify(data.tasks.map((t) => [t.id, t.version])),
      from: day,
      weekdaysOnly: true,
      budget: 60,
      ...extra,
    });
  assert.equal((await command(before, "reflow", { budget: 30 })).status, 400);
  assert.deepEqual(await current(), before);
  const reordered = await (await command(before, "reflow")).json();
  assert.deepEqual(reordered.tasks[0], before.tasks[0]);
  assert.equal(reordered.plans[0].canUndo, 1);
  assert.equal(reordered.plans[0].weekdaysOnly, 1);
  const load = new Map();
  for (const t of reordered.tasks) {
    assert.ok(![0, 6].includes(new Date(t.due).getUTCDay()));
    load.set(t.due, (load.get(t.due) ?? 0) + t.estimate);
  }
  assert.ok([...load.values()].every((n) => n <= 60));
  assert.equal((await command(before, "reflow")).status, 409);
  const restored = await (await command(reordered, "undo")).json();
  assert.deepEqual(
    restored.tasks.map((t) => t.due),
    before.tasks.map((t) => t.due),
  );
  assert.deepEqual(restored.plans, before.plans);
  const changed = await (await command(restored, "reflow")).json();
  assert.ok((await mark(changed.tasks[1])).ok);
  assert.equal((await current()).plans[0].canUndo, 0);
  assert.equal((await command(await current(), "undo")).status, 409);
  assert.equal((await current()).tasks[1].status, 3);
});
run("项目改名、归档、阻止旧写入并恢复", async () => {
  const a = await account();
  const r = await a.send("/personal", {
    action: "batch",
    project: 1,
    items: ["不可丢失"],
    day: "2030-01-01",
    interval: 1,
  });
  const { data } = await r.json();
  const postProject = (action, version) =>
    a.send("/projects", { action, id: 1, version, name: "新计划" });
  const renamed = await (await postProject("rename", 1)).json();
  assert.equal(renamed.projects[0].name, "新计划");
  const archived = await (await postProject("archive", 2)).json();
  assert.equal(archived.projects[0].archived, 1);
  assert.equal(
    (await a.send("", { ...data.tasks[0], action: "delete" })).status,
    409,
  );
  assert.equal(
    (
      await a.send("/personal", {
        action: "batch",
        project: 1,
        items: ["新"],
        day: "2030-01-01",
        interval: 1,
      })
    ).status,
    400,
  );
  const restored = await (await postProject("restore", 3)).json();
  assert.equal(restored.projects[0].archived, 0);
  assert.deepEqual(restored.tasks, data.tasks);
});
run("修改昵称和密码后旧会话失效，保留当前会话", async () => {
  const a = await account(),
    newPassword = crypto.randomUUID();
  const login = (password) =>
    post("/auth", { action: "login", password, email: a.email });
  const other = await login(a.password);
  const old = other.headers.get("set-cookie").split(";")[0];
  assert.ok((await a.send("/account", { action: "name", name: "小宁" })).ok);
  assert.equal(
    (
      await a.send("/account", {
        action: "password",
        oldPassword: "incorrect",
        password: newPassword,
      })
    ).status,
    400,
  );
  const updated = await a.send("/account", {
    action: "password",
    oldPassword: a.password,
    password: newPassword,
  });
  assert.ok(updated.ok);
  const fresh = updated.headers.get("set-cookie").split(";")[0];
  for (const cookie of [old, a.cookie])
    assert.equal(
      (await fetch(base + "/api", { headers: { cookie } })).status,
      401,
    );
  assert.ok((await fetch(base + "/api", { headers: { cookie: fresh } })).ok);
  assert.equal((await login(a.password)).status, 401);
  assert.ok((await login(newPassword)).ok);
});
run("旧数据库迁移保留任务、说明、完成时间和已有项目", async () => {
  const a = await account();
  assert.match(a.workspace, /^[a-f0-9-]{36}$/);
  const file = join(folder, a.workspace + ".db");
  const sql = new DatabaseSync(file);
  try {
    sql.exec(`CREATE TABLE projects(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
 CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,project INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,owner INTEGER NOT NULL,tag INTEGER NOT NULL,status INTEGER NOT NULL,priority INTEGER NOT NULL,due TEXT NOT NULL,cover INTEGER DEFAULT 0,version INTEGER DEFAULT 1,finished TEXT);
 CREATE TABLE plans(project INTEGER PRIMARY KEY,goal TEXT,start TEXT,days INTEGER,minutes INTEGER);
 CREATE TABLE timer(id INTEGER PRIMARY KEY,duration INTEGER,end INTEGER,remaining INTEGER,revision INTEGER,task INTEGER);
 INSERT INTO projects VALUES(1,'旧版安排');
 INSERT INTO plans VALUES(1,'旧版目标','2026-10-01',1,25);
 INSERT INTO tasks VALUES(1,1,'完成复习','预计 25 分钟 · 第 1 天'||char(10)||'写一篇笔记',0,6,3,1,'2026-10-01',0,3,'2026-10-02');`);
  } finally {
    sql.close();
  }
  const read = async () =>
    await (
      await fetch(base + "/api", { headers: { cookie: a.cookie } })
    ).json();
  const data = await read();
  assert.equal(data.tasks[0].estimate, 25);
  assert.equal(data.tasks[0].body, "写一篇笔记");
  assert.equal(data.tasks[0].finished, "2026-10-02");
  assert.equal(data.projects[0].name, "旧版安排");
  assert.deepEqual(await read(), data);
});

run("专项模板按天拆解，短时和跨月场景保持每日预算", async () => {
  const a = await account();
  for (const [text, days, minutes, match] of [
    ["备考英语四级", 60, 90, /听力/],
    ["考研复习", 90, 180, /专业课/],
    ["学习 Python", 30, 60, /消费统计/],
    ["养成阅读习惯", 21, 30, /书评/],
    ["完成课程设计", 14, 120, /评分表/],
    ["算法刷题", 30, 75, /动态规划/],
  ]) {
    const response = await a.send("/assist", {
      mode: "daily",
      day: "2099-01-29",
      text,
      days,
      minutes,
    });
    assert.equal(response.status, 200);
    const { rows } = await response.json();
    assert.equal(rows.length, days);
    assert.match(JSON.stringify(rows), match);
    for (const row of rows) {
      assert.equal(row.length, minutes < 45 ? 1 : 3);
      assert.equal(
        row.reduce((sum, t) => sum + t.minutes, 0),
        minutes,
      );
      assert.ok(
        row.every((x) => x.title.length <= 80 && x.detail.length <= 500),
      );
    }
  }
});
run("固定期限反算最小预算，核心优先填满空档并支持完整撤销", async () => {
  const a = await account();
  const goal = "算法刷题",
    day = "2099-02-01",
    days = 4,
    minutes = 120;
  const { rows } = await (
    await a.send("/assist", { mode: "daily", text: goal, day, days, minutes })
  ).json();
  const { data, created: id } = await (
    await a.send("/personal", {
      action: "schedule",
      name: goal,
      goal,
      day,
      days,
      minutes,
      rows,
    })
  ).json();
  const send = (d, strategy, from = day, action = "reflow") =>
    a.send("/projects", {
      action,
      id,
      version: d.projects.find((p) => p.id === id).version,
      stamp: JSON.stringify(d.tasks.map((t) => [t.id, t.version])),
      from,
      budget: 90,
      weekdaysOnly: false,
      strategy,
    });
  assert.equal((await send(data, "bad")).status, 400);
  assert.equal((await send(data, "priority", "2099-02-05")).status, 400);
  const deadline = await (await send(data, "deadline", "2099-02-03")).json();
  assert.equal(deadline.plans[0].minutes, 240);
  assert.ok(
    deadline.tasks.every((t) => t.due >= "2099-02-03" && t.due <= "2099-02-04"),
  );
  const restored = await (await send(deadline, "deadline", day, "undo")).json();
  const priority = await (await send(restored, "priority")).json();
  assert.equal(priority.tasks.filter((t) => !t.due).length, 4);
  assert.ok(
    priority.tasks.filter((t) => t.priority === 2).every((t) => !!t.due),
  );
  assert.deepEqual(
    priority.tasks.map((t) => t.phase),
    data.tasks.map((t) => t.phase),
  );
  for (const date of new Set(
    priority.tasks.map((t) => t.due).filter(Boolean),
  )) {
    assert.equal(
      priority.tasks
        .filter((t) => t.due === date)
        .reduce((n, t) => n + t.estimate, 0),
      90,
    );
  }
  const back = await (await send(priority, "priority", day, "undo")).json();
  assert.deepEqual(
    back.tasks.map((t) => t.due),
    data.tasks.map((t) => t.due),
  );
  assert.deepEqual(back.plans, data.plans);
});
run("最近操作按账号隔离，排除失败请求和私人内容", async () => {
  const a = await account(),
    b = await account();
  const history = (cookie, id) =>
    fetch(base + "/api/activity", { headers: { cookie, "x-workspace": id } });
  assert.equal((await history(b.cookie, a.workspace)).status, 401);
  assert.equal((await history("", a.workspace)).status, 401);
  const secret = crypto.randomUUID();
  await a.send("/personal", {
    action: "note",
    id: 0,
    revision: 0,
    name: "私密",
    body: secret,
  });
  await a.send("/personal", {
    action: "note",
    id: 0,
    revision: 0,
    name: "",
    body: secret,
  });
  const { items } = await (await history(a.cookie, a.workspace)).json();
  assert.equal(items.length, 1);
  assert.equal(items[0].label, "保存笔记");
  assert.ok(!JSON.stringify(items).includes(secret));
  assert.deepEqual(
    (await (await history(b.cookie, b.workspace)).json()).items,
    [],
  );
});
