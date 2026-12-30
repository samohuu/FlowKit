import { endpoint } from "../../endpoint";
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { authDB, switchSession, reserveAttempt } from "../../auth";
const derive = promisify(scrypt);
async function handlePOST(req: Request) {
  const fail = (message: string, status = 400) =>
    Response.json({ message }, { status });
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail("请求格式错误");
  const input = await req.json().catch(() => null);
  const { action, password } = input ?? {};
  if (action === "logout" || action === "demo") {
    await switchSession(action === "demo" ? "demo" : undefined);
    return Response.json({ id: action === "demo" ? "demo" : null });
  }
  const email =
    typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return fail("请输入有效邮箱");
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  )
    return fail("密码长度应为 8 至 128 位");
  if (action !== "register" && action !== "login") return fail("无效操作");
  const wait = reserveAttempt(action, email);
  if (wait)
    return Response.json(
      { message: "请求过于频繁，请在 " + wait + " 秒后重试" },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  const sql = authDB();
  let id: string;
  if (action === "register") {
    if (!name || name.length > 16) return fail("请输入 1 至 16 个字符的昵称");
    id = randomUUID();
    const salt = randomBytes(16).toString("hex");
    const key = (await derive(password, salt, 64)) as Buffer;
    if (
      !sql
        .prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)")
        .run(id, email, name, salt, key.toString("hex")).changes
    )
      return fail("邮箱已注册，请登录", 409);
  } else if (action === "login") {
    const row = sql
      .prepare("SELECT id,salt,hash FROM users WHERE email=?")
      .get(email);
    const key = (await derive(
      password,
      String(row?.salt ?? "unknown"),
      64,
    )) as Buffer;
    if (!row || !timingSafeEqual(key, Buffer.from(String(row.hash), "hex")))
      return fail("邮箱或密码错误", 401);
    if (
      !sql
        .prepare("SELECT 1 FROM users WHERE id=? AND hash=?")
        .get(row.id, row.hash)
    )
      return fail("凭据已更新，请重新登录", 401);
    id = String(row.id);
  } else return fail("无效操作");
  await switchSession(id);
  return Response.json({ id });
}

export const POST = endpoint(handlePOST);
