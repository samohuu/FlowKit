import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import next from "next";
import assert from "node:assert/strict";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}
const mock = createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const input = JSON.parse(body).messages.at(-1).content;
  const content =
    input === "定制计划"
      ? JSON.stringify([
          [
            ["准备", "列出两份资料"],
            ["动手", "完成一次练习"],
            ["复盘", "记录实际结果"],
          ],
        ])
      : input === "测试目标"
        ? '["先阅读","再练习"]'
        : input === "本周记录"
          ? "模拟周报"
          : "not json";
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
});
assert.ok(process.env.FLOW_DATA_DIR);
process.env.FLOW_AI_URL = await listen(mock);
process.env.FLOW_AI_MODEL = "test";
process.env.FLOW_AI_KEY = "test";
const app = next({ dev: false });
await app.prepare();
const server = createServer(app.getRequestHandler());
try {
  const url = await listen(server);
  const child = spawn(
    process.execPath,
    process.argv.includes("--browser")
      ? ["tests/browser.mjs"]
      : [
          "--test",
          "tests/tasks.test.mjs",
          "tests/personal.test.mjs",
          "tests/snapshot.test.mjs",
        ],
    { env: { ...process.env, TEST_URL: url }, stdio: "inherit" },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  server.close();
  mock.close();
  await app.close();
}
