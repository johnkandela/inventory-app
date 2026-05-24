import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { withIdempotency } from "@/lib/idempotency";
import { checkAndExpireReservation } from "@/lib/expiry";
import { ReservationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  return withIdempotency(request, async () => {
    const justExpired = await checkAndExpireReservation(id);
    if (justExpired) {
      return {
        statusCode: 410,
        body: { error: "Reservation has expired", message: "The reservation window has passed. Please start a new reservation." },
      };
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
    });

    if (!reservation) return { statusCode: 404, body: { error: "Reservation not found" } };

    if (reservation.status === ReservationStatus.EXPIRED) {
      return { statusCode: 410, body: { error: "Reservation has expired" } };
    }
    if (reservation.status === ReservationStatus.CONFIRMED) {
      return { statusCode: 200, body: { id: reservation.id, status: reservation.status, confirmedAt: reservation.confirmedAt?.toISOString() ?? null, message: "Reservation already confirmed" } };
    }
    if (reservation.status === ReservationStatus.RELEASED) {
      return { statusCode: 409, body: { error: "Reservation has already been released" } };
    }

    const now = new Date();
    const [confirmed] = await prisma.$transaction([
      prisma.reservation.update({
        where: { id },
        data: { status: ReservationStatus.CONFIRMED, confirmedAt: now },
      }),
      prisma.stockLevel.update({
        where: { productId_warehouseId: { productId: reservation.productId, warehouseId: reservation.warehouseId } },
        data: { totalUnits: { decrement: reservation.quantity }, reserved: { decrement: reservation.quantity } },
      }),
    ]);

    return {
      statusCode: 200,
      body: {
        id: confirmed.id,
        productName: reservation.product.name,
        warehouseName: reservation.warehouse.name,
        quantity: reservation.quantity,
        status: confirmed.status,
        confirmedAt: confirmed.confirmedAt?.toISOString() ?? null,
        message: "Reservation confirmed successfully",
      },
    };
  });
}