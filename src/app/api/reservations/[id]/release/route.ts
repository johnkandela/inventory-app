import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { withIdempotency } from "@/lib/idempotency";
import { ReservationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  return withIdempotency(request, async () => {
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
    });

    if (!reservation) return { statusCode: 404, body: { error: "Reservation not found" } };

    if (reservation.status === ReservationStatus.RELEASED || reservation.status === ReservationStatus.EXPIRED) {
      return { statusCode: 200, body: { id: reservation.id, status: reservation.status, releasedAt: reservation.releasedAt?.toISOString() ?? null, message: "Reservation already released" } };
    }
    if (reservation.status === ReservationStatus.CONFIRMED) {
      return { statusCode: 409, body: { error: "Cannot release a confirmed reservation" } };
    }

    const now = new Date();
    const [released] = await prisma.$transaction([
      prisma.reservation.update({
        where: { id },
        data: { status: ReservationStatus.RELEASED, releasedAt: now },
      }),
      prisma.stockLevel.update({
        where: { productId_warehouseId: { productId: reservation.productId, warehouseId: reservation.warehouseId } },
        data: { reserved: { decrement: reservation.quantity } },
      }),
    ]);

    return {
      statusCode: 200,
      body: {
        id: released.id,
        productName: reservation.product.name,
        warehouseName: reservation.warehouse.name,
        quantity: reservation.quantity,
        status: released.status,
        releasedAt: released.releasedAt?.toISOString() ?? null,
        message: "Reservation released successfully",
      },
    };
  });
}