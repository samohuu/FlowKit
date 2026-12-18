import { cookies } from "next/headers";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";

let accounts: DatabaseSync;
export function authDB() {
  if (accounts) return accounts;
  mkdirSync("data", { recursive: true });
  accounts = new DatabaseSync("data/accounts.db");
  accounts.exec(`PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,workspace TEXT NOT NULL,expires INTEGER NOT NULL);`);
  return accounts;
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function currentUser() {
  const token = (await cookies()).get("flow_session")?.value;
  if (!token) return null;
  const row = authDB()
    .prepare(
      `SELECT workspace,name FROM sessions LEFT JOIN users ON users.id=sessions.workspace
 WHERE digest=? AND expires>? AND (workspace='demo' OR users.id IS NOT NULL)`,
    )
    .get(digest(token), Date.now());
  return row
    ? { id: String(row.workspace), name: String(row.name ?? "林一") }
    : null;
}
export async function switchSession(id?: string) {
  const jar = await cookies(),
    sql = authDB(),
    old = jar.get("flow_session")?.value;
  sql
    .prepare("DELETE FROM sessions WHERE expires<=? OR digest=?")
    .run(Date.now(), digest(old || ""));
  if (!id) {
    jar.delete("flow_session");
    return;
  }
  const token = randomBytes(32).toString("hex"),
    maxAge = 604800;
  sql
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(digest(token), id, Date.now() + 1000 * maxAge);
  jar.set("flow_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: process.env.COOKIE_SECURE === "true",
  });
}
