import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { expireOverdueReservations } from "@/lib/expiry";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await expireOverdueReservations();

    const products = await prisma.product.findMany({
      include: {
        stockLevels: {
          include: {
            warehouse: { select: { id: true, name: true, location: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    const response = products.map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      description: product.description,
      price: Number(product.price),
      imageUrl: product.imageUrl,
      stockLevels: product.stockLevels.map((sl) => ({
        warehouseId: sl.warehouseId,
        warehouseName: sl.warehouse.name,
        warehouseLocation: sl.warehouse.location,
        totalUnits: sl.totalUnits,
        reserved: sl.reserved,
        available: Math.max(0, sl.totalUnits - sl.reserved),
      })),
    }));

    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}