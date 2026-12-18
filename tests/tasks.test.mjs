import test from "node:test";
import assert from "node:assert/strict";

const url = new URL("/api", process.env.TEST_URL || "http://127.0.0.1:3100");
const auth = (action, fields = {}, cookie = "") =>
  fetch(new URL("/api/auth", url), {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ action, ...fields }),
  });
const cookieOf = (r) => r.headers.get("set-cookie").split(";")[0];
const cookie = cookieOf(await auth("demo"));
const post = (task, action = "save") =>
  fetch(url, {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ...task, action, workspace: "demo" }),
  });
async function read() {
  const res = await fetch(url, { headers: { cookie } });
  assert.equal(res.status, 200);
  return (await res.json()).tasks;
}
const sample = {
  id: 0,
  version: 0,
  project: 1,
  title: "回归测试 " + crypto.randomUUID(),
  body: "",

  status: 0,
  priority: 1,
  due: "",
  tag: 1,
  cover: 0,
  note: "初始评论",
};

test("拒绝空标题、非法状态和无效日期", async () => {
  for (const change of [{ title: " " }, { status: 4 }, { due: "2026-02-30" }]) {
    assert.equal((await post({ ...sample, ...change })).status, 400);
  }
});
test("创建、评论、并发更新与删除", async () => {
  const response = await post(sample);
  assert.equal(response.status, 200);
  const original = (await response.json()).tasks.find(
    (t) => t.title === sample.title,
  );
  assert.ok(original);
  const getTask = async () => (await read()).find((t) => t.id === original.id);
  try {
    assert.equal(original.comments[0].text, sample.note);
    const writes = await Promise.all(
      [1, 2].map((status) => post({ ...original, status, note: "变更状态" })),
    );
    assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
    const latest = await getTask();
    assert.equal(latest.status, writes.findIndex((r) => r.ok) + 1);
    assert.equal(latest.version, original.version + 1);
    assert.equal(latest.comments.length, 2);
    assert.equal((await post(original, "delete")).status, 409);
  } finally {
    const latest = await getTask();
    if (latest) assert.equal((await post(latest, "delete")).status, 200);
  }
  assert.equal(await getTask(), undefined);
});

const personal = (v) =>
  fetch(new URL("/api/personal", url), {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ workspace: "demo", ...v }),
  });
test("打卡幂等、拒绝未来日期，笔记检查编辑版本", async () => {
  const name = crypto.randomUUID().slice(0, 28);
  const { journal } = await (await personal({ action: "habit", name })).json();
  const id = journal.habits.find((h) => h.name === name).id;
  try {
    const mark = { action: "check", id, day: journal.today, done: true };
    await personal(mark);
    const result = await (await personal(mark)).json();
    assert.deepEqual(result.journal.habits.find((h) => h.id === id).days, [
      journal.today,
    ]);
    assert.equal((await personal({ ...mark, day: "9999-01-01" })).status, 400);
  } finally {
    await personal({ action: "dropHabit", id });
  }
  const input = { action: "note", name, id: 0, revision: 0, body: "example" };
  const saved = await (await personal(input)).json();
  const note = saved.journal.notes.find((n) => n.title === name);
  const update = {
    ...input,
    id: note.id,
    revision: note.version,
    body: "updated",
  };
  try {
    assert.ok((await personal(update)).ok);
    assert.equal((await personal(update)).status, 400);
  } finally {
    await personal({ action: "dropNote", id: note.id, revision: 2 });
  }
});
test("批量排期跨月，非法批次不写入，完成与重新打开同步周报日期", async () => {
  const title = crypto.randomUUID();
  const input = {
    action: "batch",
    project: 1,
    day: "2028-02-28",
    interval: 2,
    items: [title, title + "b"],
  };
  assert.equal((await personal({ ...input, items: [title, " "] })).status, 400);
  const { data } = await (await personal(input)).json();
  const tasks = data.tasks.filter((t) => t.title.startsWith(title));
  try {
    assert.deepEqual(
      tasks.map((t) => t.due),
      ["2028-02-28", "2028-03-01"],
    );
    const change = async (t, status) =>
      (await (await post({ ...t, status, note: "" })).json()).tasks.find(
        (row) => row.id === t.id,
      );
    const done = await change(tasks[0], 3);
    assert.ok(done.finished);
    assert.equal((await change(done, 0)).finished, null);
  } finally {
    for (const t of await read())
      if (t.title.startsWith(title)) await post(t, "delete");
  }
  assert.equal(
    (await personal({ ...input, workspace: "another" })).status,
    401,
  );
});
test("未登录、工作区不匹配及退出后的写入被拒绝", async () => {
  assert.equal((await fetch(url)).status, 401);
  const stale = await fetch(url, {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ...sample, workspace: "another", action: "save" }),
  });
  assert.equal(stale.status, 401);
  assert.ok((await auth("logout", {}, cookie)).ok);
  assert.equal((await post(sample)).status, 401);
});
