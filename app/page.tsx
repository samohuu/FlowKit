import { snapshot, settle } from "./journal";
import { currentUser } from "./auth";
import SignIn from "./signin";
import { db, read } from "./db";
import Board from "./board";
export const dynamic = "force-dynamic";
export default async function Home() {
  const user = await currentUser();
  if (!user) return <SignIn />;
  const sql = db(user.id);
  try {
    sql.exec("BEGIN IMMEDIATE");
    const now = Date.now();
    settle(sql, now);
    const journal = snapshot(sql, now);
    sql.exec("COMMIT");
    return (
      <Board journal={journal} key={user.id} user={user} initial={read(sql)} />
    );
  } finally {
    sql.close();
  }
}
