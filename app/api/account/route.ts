import { endpoint } from "../../endpoint";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { currentUser, authDB, reserveAttempt, switchSession } from "../../auth";
const derive = promisify(scrypt);
async function handlePOST(req: Request) {
  const fail = (message: string, status = 400) =>
    Response.json({ message }, { status });
  if (req.headers.get("content-type") !== "application/json")
    return fail("格式错误");
  const input = await req.json().catch(() => null);
  const user = await currentUser();
  if (!user || user.id === "demo" || user.id !== input?.workspace)
    return fail("请登录个人账号", 403);
  const sql = authDB();
  if (input.action === "name") {
    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 16
    )
      return fail("昵称应为 1 至 16 个字符。");
    sql
      .prepare("UPDATE users SET name=? WHERE id=?")
      .run(input.name.trim(), user.id);
    return Response.json({ name: input.name.trim() });
  }
  const { oldPassword, password } = input;
  if (
    input.action !== "password" ||
    typeof oldPassword !== "string" ||
    oldPassword.length > 128 ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  )
    return fail("密码应为 8 至 128 位。");
  const row = sql
    .prepare("SELECT email,salt,hash FROM users WHERE id=?")
    .get(user.id)!;
  const wait = reserveAttempt("login", String(row.email));
  if (wait) return fail("请在 " + wait + " 秒后重试。", 429);
  const key = (await derive(oldPassword, String(row.salt), 64)) as Buffer;
  if (!timingSafeEqual(key, Buffer.from(String(row.hash), "hex")))
    return fail("当前密码不正确。");
  if (password === oldPassword) return fail("新密码和旧密码相同。");
  const salt = randomBytes(16).toString("hex");
  const next = (await derive(password, salt, 64)) as Buffer;
  if ((await currentUser())?.id !== user.id) return fail("请重新登录", 403);
  sql.exec("BEGIN IMMEDIATE");
  try {
    if (
      !sql
        .prepare("UPDATE users SET salt=?,hash=? WHERE id=? AND hash=?")
        .run(salt, next.toString("hex"), user.id, row.hash).changes
    ) {
      sql.exec("ROLLBACK");
      return fail("账号已更新，请重新登录。", 409);
    }
    sql.prepare("DELETE FROM sessions WHERE workspace=?").run(user.id);
    sql.exec("COMMIT");
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
  await switchSession(user.id);
  return Response.json({ ok: true });
}

export const POST = endpoint(handlePOST);
