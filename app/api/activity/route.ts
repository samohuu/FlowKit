import { endpoint } from "../../endpoint";
import { currentUser } from "../../auth";
import { db } from "../../db";
export const GET = endpoint(async (req) => {
  const user = await currentUser();
  if (!user || req.headers.get("x-workspace") !== user.id)
    return Response.json({ message: "请重新登录" }, { status: 401 });
  const sql = db(user.id);
  try {
    return Response.json(
      {
        items: sql
          .prepare(
            "SELECT id,label,at FROM activity ORDER BY id DESC LIMIT 100",
          )
          .all(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } finally {
    sql.close();
  }
});
