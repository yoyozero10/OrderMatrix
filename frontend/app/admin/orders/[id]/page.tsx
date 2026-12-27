import { OrderDetail } from "@/components/order/order-detail";

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  return <OrderDetail orderId={params.id} admin />;
}
