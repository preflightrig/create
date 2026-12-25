import { Suspense } from "react";
import { OrderList } from "@/components/order-list";
import { listOrders } from "@/server/orders";
import { remove } from "./actions";

async function Orders() {
  return <OrderList orders={await listOrders()} onRemove={remove} />;
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Orders />
    </Suspense>
  );
}
