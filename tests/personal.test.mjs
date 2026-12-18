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
