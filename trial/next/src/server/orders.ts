import "server-only";
import { sql } from "./db";

export type Order = { id: string; total: number };

export async function listOrders(): Promise<Order[]> {
  return sql<Order[]>`select id, total from orders`;
}

export async function removeOrder(id: string) {
  await sql`delete from orders where id = ${id}`;
}
