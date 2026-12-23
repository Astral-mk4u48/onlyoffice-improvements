import { NextResponse } from "next/server";
import { checkStoreHealth } from "@/lib/collab-store";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bootTime = Date.now();

export async function GET() {
  const requestId = createRequestId();
  const health = await checkStoreHealth();
  const status = health.healthy ? 200 : 503;

  logger.info(
    { requestId, backend: health.backend, healthy: health.healthy },
    "Health check evaluated"
  );

  return NextResponse.json(
    {
      status: health.healthy ? "ok" : "degraded",
      backend: health.backend,
      activeRooms: health.activeRooms,
      uptimeSeconds: Math.floor((Date.now() - bootTime) / 1000),
      timestamp: new Date().toISOString(),
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
      },
    }
  );
}
