import { prisma } from "./db";

const IDEMPOTENCY_TTL_HOURS = 24;

export interface StoredResponse {
  statusCode: number;
  body: unknown;
}

export async function getIdempotentResponse(key: string): Promise<StoredResponse | null> {
  const record = await prisma.idempotencyRecord.findUnique({ where: { key } });
  if (!record) return null;
  if (record.expiresAt < new Date()) {
    await prisma.idempotencyRecord.delete({ where: { key } }).catch(() => {});
    return null;
  }
  return { statusCode: record.statusCode, body: record.response };
}

export async function storeIdempotentResponse(key: string, statusCode: number, body: unknown): Promise<void> {
  const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000);
  await prisma.idempotencyRecord.upsert({
    where: { key },
    create: { key, statusCode, response: body as never, expiresAt },
    update: { statusCode, response: body as never, expiresAt },
  });
}

export async function withIdempotency(
  request: Request,
  handler: () => Promise<{ statusCode: number; body: unknown }>
): Promise<Response> {
  const idempotencyKey = request.headers.get("Idempotency-Key");

  if (idempotencyKey) {
    const cached = await getIdempotentResponse(idempotencyKey);
    if (cached) {
      return Response.json(cached.body, {
        status: cached.statusCode,
        headers: { "Idempotency-Replay": "true" },
      });
    }
  }

  const result = await handler();

  if (idempotencyKey) {
    storeIdempotentResponse(idempotencyKey, result.statusCode, result.body).catch(console.error);
  }

  return Response.json(result.body, { status: result.statusCode });
}