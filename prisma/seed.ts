import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  await prisma.reservation.deleteMany();
  await prisma.stockLevel.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();
  await prisma.idempotencyRecord.deleteMany();

  const warehouses = await Promise.all([
    prisma.warehouse.create({ data: { name: "East Coast Hub", location: "New York, NY" } }),
    prisma.warehouse.create({ data: { name: "West Coast Hub", location: "Los Angeles, CA" } }),
    prisma.warehouse.create({ data: { name: "Central Depot", location: "Chicago, IL" } }),
  ]);

  console.log(`✅ Created ${warehouses.length} warehouses`);

  const products = await Promise.all([
    prisma.product.create({
      data: {
        name: "Wireless Noise-Cancelling Headphones",
        sku: "WNC-HP-001",
        description: "Premium over-ear headphones with 30-hour battery life and active noise cancellation.",
        price: 299.99,
        imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400",
      },
    }),
    prisma.product.create({
      data: {
        name: "Mechanical Keyboard",
        sku: "MK-KB-002",
        description: "Compact TKL mechanical keyboard with Cherry MX switches and RGB backlighting.",
        price: 149.99,
        imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400",
      },
    }),
    prisma.product.create({
      data: {
        name: "4K Webcam",
        sku: "4K-WC-003",
        description: "Ultra HD webcam with built-in ring light and auto-focus for professional streaming.",
        price: 199.99,
        imageUrl: "https://images.unsplash.com/photo-1526406915894-7bcd65f60845?w=400",
      },
    }),
    prisma.product.create({
      data: {
        name: "Ergonomic Mouse",
        sku: "ERG-MS-004",
        description: "Vertical ergonomic mouse with 6 programmable buttons and wireless connectivity.",
        price: 79.99,
        imageUrl: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400",
      },
    }),
    prisma.product.create({
      data: {
        name: "USB-C Hub",
        sku: "USB-HB-005",
        description: "10-in-1 USB-C hub with 4K HDMI, 100W PD charging, and SD card reader.",
        price: 59.99,
        imageUrl: "https://images.unsplash.com/photo-1625842268584-8f3296236761?w=400",
      },
    }),
    prisma.product.create({
      data: {
        name: "Monitor Light Bar",
        sku: "MON-LB-006",
        description: "Asymmetric monitor-mounted light bar with wireless dimmer and color temperature control.",
        price: 49.99,
        imageUrl: "https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=400",
      },
    }),
  ]);

  console.log(`✅ Created ${products.length} products`);

  const stockData = [
    { productIdx: 0, warehouseIdx: 0, total: 15, reserved: 0 },
    { productIdx: 0, warehouseIdx: 1, total: 8, reserved: 0 },
    { productIdx: 0, warehouseIdx: 2, total: 3, reserved: 0 },
    { productIdx: 1, warehouseIdx: 0, total: 25, reserved: 0 },
    { productIdx: 1, warehouseIdx: 1, total: 12, reserved: 0 },
    { productIdx: 1, warehouseIdx: 2, total: 1, reserved: 0 },
    { productIdx: 2, warehouseIdx: 0, total: 10, reserved: 0 },
    { productIdx: 2, warehouseIdx: 2, total: 5, reserved: 0 },
    { productIdx: 3, warehouseIdx: 0, total: 50, reserved: 0 },
    { productIdx: 3, warehouseIdx: 1, total: 30, reserved: 0 },
    { productIdx: 3, warehouseIdx: 2, total: 20, reserved: 0 },
    { productIdx: 4, warehouseIdx: 0, total: 0, reserved: 0 },
    { productIdx: 4, warehouseIdx: 1, total: 7, reserved: 0 },
    { productIdx: 5, warehouseIdx: 0, total: 18, reserved: 0 },
    { productIdx: 5, warehouseIdx: 1, total: 9, reserved: 0 },
    { productIdx: 5, warehouseIdx: 2, total: 11, reserved: 0 },
  ];

  await Promise.all(
    stockData.map(({ productIdx, warehouseIdx, total, reserved }) =>
      prisma.stockLevel.create({
        data: {
          productId: products[productIdx].id,
          warehouseId: warehouses[warehouseIdx].id,
          totalUnits: total,
          reserved,
        },
      })
    )
  );

  console.log(`✅ Created ${stockData.length} stock levels`);
  console.log("🎉 Seeding complete!");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });