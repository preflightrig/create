import "server-only";
import { sql } from "./db";
import { requireUser } from "./session";

export type Order = { id: string; total: number };

export async function listOrders(): Promise<Order[]> {
  return sql<Order[]>`select id, total from orders where user_id = ${await requireUser()}`;
}

export async function removeOrder(id: string) {
  await sql`delete from orders where id = ${id} and user_id = ${await requireUser()}`;
}
