"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

interface StockLevel {
  warehouseId: string;
  warehouseName: string;
  warehouseLocation: string;
  totalUnits: number;
  reserved: number;
  available: number;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  stockLevels: StockLevel[];
}

interface ReserveState {
  productId: string;
  warehouseId: string;
  quantity: number;
}

function StockBadge({ available }: { available: number }) {
  if (available === 0)
    return (
      <span className="badge-out-of-stock inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Out of stock
      </span>
    );
  if (available <= 3)
    return (
      <span className="badge-low-stock inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Only {available} left
      </span>
    );
  return (
    <span className="badge-in-stock inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      {available} available
    </span>
  );
}

function ReserveModal({
  product,
  onClose,
  onSuccess,
}: {
  product: Product;
  onClose: () => void;
  onSuccess: (reservationId: string) => void;
}) {
  const availableStock = product.stockLevels.filter((sl) => sl.available > 0);
  const [selectedWarehouse, setSelectedWarehouse] = useState(
    availableStock[0]?.warehouseId ?? ""
  );
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedLevel = product.stockLevels.find(
    (sl) => sl.warehouseId === selectedWarehouse
  );

  async function handleReserve() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `${product.id}-${selectedWarehouse}-${Date.now()}`,
        },
        body: JSON.stringify({
          productId: product.id,
          warehouseId: selectedWarehouse,
          quantity,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setError(
            `Not enough stock. Only ${data.available ?? 0} unit(s) available.`
          );
        } else {
          setError(data.error ?? "Something went wrong");
        }
        return;
      }
      onSuccess(data.id);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-stone-200">
        {/* Header */}
        <div className="border-b border-stone-100 px-6 py-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Reserve item
              </h2>
              <p className="mt-0.5 text-sm text-stone-500">{product.name}</p>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Warehouse selector */}
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-stone-500">
              Ship from
            </label>
            <div className="space-y-2">
              {product.stockLevels.map((sl) => (
                <button
                  key={sl.warehouseId}
                  onClick={() => {
                    if (sl.available > 0) setSelectedWarehouse(sl.warehouseId);
                  }}
                  disabled={sl.available === 0}
                  className={`w-full rounded-xl border px-4 py-3 text-left transition-all ${
                    selectedWarehouse === sl.warehouseId
                      ? "border-stone-900 bg-stone-900 text-white"
                      : sl.available === 0
                      ? "cursor-not-allowed border-stone-100 bg-stone-50 opacity-50"
                      : "border-stone-200 hover:border-stone-300 hover:bg-stone-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium">{sl.warehouseName}</div>
                      <div
                        className={`text-xs ${
                          selectedWarehouse === sl.warehouseId
                            ? "text-stone-300"
                            : "text-stone-500"
                        }`}
                      >
                        {sl.warehouseLocation}
                      </div>
                    </div>
                    <StockBadge available={sl.available} />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Quantity */}
          {selectedLevel && selectedLevel.available > 0 && (
            <div>
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-stone-500">
                Quantity
              </label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50"
                >
                  −
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  onClick={() =>
                    setQuantity(
                      Math.min(selectedLevel.available, quantity + 1)
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:bg-stone-50"
                >
                  +
                </button>
                <span className="text-xs text-stone-400">
                  max {selectedLevel.available}
                </span>
              </div>
            </div>
          )}

          {/* Price summary */}
          <div className="rounded-xl bg-stone-50 px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-stone-600">
                {quantity} × ${product.price.toFixed(2)}
              </span>
              <span className="text-sm font-semibold text-stone-900">
                ${(product.price * quantity).toFixed(2)}
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-400">
              Reservation held for 15 minutes
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-stone-100 px-6 py-4 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            onClick={handleReserve}
            disabled={loading || !selectedWarehouse || availableStock.length === 0}
            className="flex-1 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Reserving…
              </span>
            ) : (
              "Reserve now"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductCard({
  product,
  onReserve,
}: {
  product: Product;
  onReserve: (product: Product) => void;
}) {
  const totalAvailable = product.stockLevels.reduce(
    (sum, sl) => sum + sl.available,
    0
  );
  const hasStock = totalAvailable > 0;

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition-shadow hover:shadow-md">
      {/* Image */}
      <div className="relative overflow-hidden bg-stone-100 aspect-[4/3]">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-stone-300">
            <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-stone-900">
              {product.name}
            </h3>
            <p className="font-mono text-xs text-stone-400">{product.sku}</p>
          </div>
          <span className="flex-shrink-0 text-sm font-semibold text-stone-900">
            ${product.price.toFixed(2)}
          </span>
        </div>

        {product.description && (
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-500">
            {product.description}
          </p>
        )}

        {/* Stock per warehouse */}
        <div className="mt-4 space-y-1.5">
          {product.stockLevels.map((sl) => (
            <div
              key={sl.warehouseId}
              className="flex items-center justify-between text-xs"
            >
              <span className="text-stone-500 truncate">{sl.warehouseName}</span>
              <StockBadge available={sl.available} />
            </div>
          ))}
          {product.stockLevels.length === 0 && (
            <p className="text-xs text-stone-400">No stock locations</p>
          )}
        </div>

        {/* Action */}
        <div className="mt-4 pt-4 border-t border-stone-100">
          <button
            onClick={() => onReserve(product)}
            disabled={!hasStock}
            className={`w-full rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
              hasStock
                ? "bg-stone-900 text-white hover:bg-stone-800"
                : "cursor-not-allowed bg-stone-100 text-stone-400"
            }`}
          >
            {hasStock ? "Reserve" : "Out of stock"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Failed to load products");
      setProducts(await res.json());
      setError(null);
    } catch {
      setError("Failed to load products. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  function handleReservationSuccess(reservationId: string) {
    setSelectedProduct(null);
    router.push(`/reservations/${reservationId}`);
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-stone-200 border-t-stone-900" />
          <p className="text-sm text-stone-500">Loading inventory…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <svg className="h-6 w-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p className="text-sm text-stone-600">{error}</p>
          <button
            onClick={fetchProducts}
            className="mt-3 text-sm font-medium text-stone-900 underline"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Page header */}
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
            Products
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {products.length} items · Stock updated in real-time
          </p>
        </div>

        {/* Grid */}
        {products.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-stone-400">No products found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onReserve={setSelectedProduct}
              />
            ))}
          </div>
        )}
      </div>

      {/* Reserve Modal */}
      {selectedProduct && (
        <ReserveModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onSuccess={handleReservationSuccess}
        />
      )}
    </>
  );
}