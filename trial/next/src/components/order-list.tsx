import type { Order } from "@/server/orders";
import { euros } from "@/lib/money";
import { RemoveButton } from "./remove-button";

export function OrderList({ orders, onRemove }: { orders: Order[]; onRemove: (id: string) => Promise<void> }) {
  return orders.map((o) => (
    <p key={o.id}>
      {euros(o.total)} <RemoveButton onRemove={onRemove.bind(null, o.id)} />
    </p>
  ));
}
