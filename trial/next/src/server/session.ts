import "server-only";
import { cookies } from "next/headers";
import { sql } from "./db";

export async function requireUser(): Promise<string> {
  const token = (await cookies()).get("session")?.value ?? "";
  const [session] = await sql<{ user_id: string }[]>`select user_id from sessions where token = ${token} and expires > now()`;
  if (!session) throw new Error("Sign in first");
  return session.user_id;
}
