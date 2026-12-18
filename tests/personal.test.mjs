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
