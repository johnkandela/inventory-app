import { prisma } from "./db";
import { ReservationStatus } from "@prisma/client";

export async function expireOverdueReservations(): Promise<number> {
  const now = new Date();

  const expired = await prisma.reservation.findMany({
    where: { status: ReservationStatus.PENDING, expiresAt: { lt: now } },
    select: { id: true, productId: true, warehouseId: true, quantity: true },
  });

  if (expired.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    await tx.reservation.updateMany({
      where: { id: { in: expired.map((r) => r.id) } },
      data: { status: ReservationStatus.EXPIRED, releasedAt: now },
    });

    const grouped = new Map<string, { productId: string; warehouseId: string; quantity: number }>();
    for (const r of expired) {
      const key = `${r.productId}:${r.warehouseId}`;
      const existing = grouped.get(key);
      if (existing) { existing.quantity += r.quantity; }
      else { grouped.set(key, { productId: r.productId, warehouseId: r.warehouseId, quantity: r.quantity }); }
    }

    await Promise.all(
      Array.from(grouped.values()).map(({ productId, warehouseId, quantity }) =>
        tx.stockLevel.update({
          where: { productId_warehouseId: { productId, warehouseId } },
          data: { reserved: { decrement: quantity } },
        })
      )
    );
  });

  console.log(`⏰ Expired ${expired.length} reservations`);
  return expired.length;
}

export async function checkAndExpireReservation(reservationId: string): Promise<boolean> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { status: true, expiresAt: true, productId: true, warehouseId: true, quantity: true },
  });

  if (!reservation || reservation.status !== ReservationStatus.PENDING) return false;
  if (reservation.expiresAt >= new Date()) return false;

  await prisma.$transaction([
    prisma.reservation.update({
      where: { id: reservationId },
      data: { status: ReservationStatus.EXPIRED, releasedAt: new Date() },
    }),
    prisma.stockLevel.update({
      where: { productId_warehouseId: { productId: reservation.productId, warehouseId: reservation.warehouseId } },
      data: { reserved: { decrement: reservation.quantity } },
    }),
  ]);

  return true;
}