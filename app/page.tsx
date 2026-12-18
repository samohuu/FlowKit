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
    return <Board key={user.id} user={user} initial={read(sql)} />;
  } finally {
    sql.close();
  }
}
