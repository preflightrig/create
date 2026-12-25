"use server";

import { revalidatePath } from "next/cache";
import { removeOrder } from "@/server/orders";

export async function remove(id: string) {
  await removeOrder(id);
  revalidatePath("/orders");
}
