import { endpoint } from "../../endpoint";
import { record } from "../../activity";
import { currentUser } from "../../auth";
import { db, read } from "../../db";
import { settle, snapshot, change } from "../../journal";
export const dynamic = "force-dynamic";
async function handle(req: Request, write: boolean) {
  const user = await currentUser();
  const v =
    write && req.headers.get("content-type") === "application/json"
      ? await req.json().catch(() => null)
      : null;
  if (!user || (write && user.id !== v?.workspace))
    return Response.json({ message: "请重新登录" }, { status: 401 });
  const sql = db(user.id);
  try {
    sql.exec("BEGIN IMMEDIATE");
    const now = Date.now();
    settle(sql, now);
    const message = write ? change(sql, v, now) : undefined;
    if (write && !message) record(sql, v.action);
    const journal = snapshot(sql, now);
    const data =
      (!write || v?.action === "batch" || v?.action === "schedule") && !message
        ? read(sql)
        : undefined;
    sql.exec("COMMIT");
    return Response.json(
      {
        journal,
        data,
        message,
        workspace: user.id,
        created:
          v?.action === "schedule" ? data?.projects.at(-1)?.id : undefined,
      },
      { status: message ? 400 : 200 },
    );
  } finally {
    sql.close();
  }
}
async function handleGET(req: Request) {
  return handle(req, false);
}
async function handlePOST(req: Request) {
  return handle(req, true);
}

export const GET = endpoint(handleGET);

export const POST = endpoint(handlePOST);
