import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withLock } from "@/lib/redis";
import { withIdempotency } from "@/lib/idempotency";
import { CreateReservationSchema } from "@/lib/schemas";
import { ReservationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const RESERVATION_TTL_MINUTES = 15;

export async function POST(request: NextRequest) {
  return withIdempotency(request, async () => {
    let body: unknown;
    try { body = await request.json(); }
    catch { return { statusCode: 400, body: { error: "Invalid JSON body" } }; }

    const parsed = CreateReservationSchema.safeParse(body);
    if (!parsed.success) {
      return { statusCode: 400, body: { error: "Validation failed", details: parsed.error.flatten() } };
    }

    const { productId, warehouseId, quantity } = parsed.data;
    const lockKey = `reserve:${productId}:${warehouseId}`;

    try {
      return await withLock(lockKey, async () => {
        const stockLevel = await prisma.stockLevel.findUnique({
          where: { productId_warehouseId: { productId, warehouseId } },
        });

        if (!stockLevel) {
          return { statusCode: 404, body: { error: "Product not found in the specified warehouse" } };
        }

        const available = stockLevel.totalUnits - stockLevel.reserved;
        if (available < quantity) {
          return { statusCode: 409, body: { error: "Insufficient stock", available, requested: quantity } };
        }

        const expiresAt = new Date(Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000);

        const [reservation] = await prisma.$transaction([
          prisma.reservation.create({
            data: { productId, warehouseId, quantity, status: ReservationStatus.PENDING, expiresAt },
            include: {
              product: { select: { name: true, sku: true } },
              warehouse: { select: { name: true } },
            },
          }),
          prisma.stockLevel.update({
            where: { productId_warehouseId: { productId, warehouseId } },
            data: { reserved: { increment: quantity } },
          }),
        ]);

        return {
          statusCode: 201,
          body: {
            id: reservation.id,
            productId: reservation.productId,
            productName: reservation.product.name,
            productSku: reservation.product.sku,
            warehouseId: reservation.warehouseId,
            warehouseName: reservation.warehouse.name,
            quantity: reservation.quantity,
            status: reservation.status,
            expiresAt: reservation.expiresAt.toISOString(),
            confirmedAt: null,
            releasedAt: null,
            createdAt: reservation.createdAt.toISOString(),
          },
        };
      });
    } catch (lockError) {
      console.error("Lock acquisition failed:", lockError);
      return { statusCode: 503, body: { error: "Service temporarily unavailable, please retry" } };
    }
  });
}

export async function GET() {
  try {
    const reservations = await prisma.reservation.findMany({
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json(
      reservations.map((r) => ({
        id: r.id,
        productId: r.productId,
        productName: r.product.name,
        productSku: r.product.sku,
        warehouseId: r.warehouseId,
        warehouseName: r.warehouse.name,
        quantity: r.quantity,
        status: r.status,
        expiresAt: r.expiresAt.toISOString(),
        confirmedAt: r.confirmedAt?.toISOString() ?? null,
        releasedAt: r.releasedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error("GET /api/reservations error:", error);
    return NextResponse.json({ error: "Failed to fetch reservations" }, { status: 500 });
  }
}