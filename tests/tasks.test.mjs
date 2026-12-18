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
  owner: 0,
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
