import { NextResponse } from "next/server";
import { createCollabRoom } from "@/lib/collab-store";
import { createRequestId, logger } from "@/lib/logger";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { CollabCreateRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = createRequestId();
  const ip = extractClientIp(request);
  const rl = checkRateLimit(`collab-create:${ip}`, 30, 60_000);

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Room creation rate limit reached. Try again shortly." },
      { status: 429, headers: { "X-Request-Id": requestId } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const parsed = CollabCreateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid collaboration room payload.",
        details: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const room = await createCollabRoom(
    parsed.data.clientId,
    parsed.data.clientName,
    parsed.data.state
  );

  logger.info(
    { requestId, roomId: room.roomId, mode: room.state.mode },
    "Collaboration room created"
  );

  return NextResponse.json(
    { room, requestId },
    {
      status: 201,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    }
  );
}
