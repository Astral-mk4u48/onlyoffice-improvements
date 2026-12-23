import { NextResponse } from "next/server";
import { getCollabRoom, syncCollabRoom } from "@/lib/collab-store";
import { createRequestId, logger } from "@/lib/logger";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { CollabSyncRequestSchema, RoomIdParamSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ roomId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const { roomId } = await context.params;
  const idCheck = RoomIdParamSchema.safeParse(roomId);
  if (!idCheck.success) {
    return NextResponse.json(
      { error: "Invalid room identifier." },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const url = new URL(request.url);
  const clientId = url.searchParams.get("clientId")?.slice(0, 64) ?? undefined;
  const clientName = url.searchParams.get("clientName")?.slice(0, 60) ?? undefined;

  const room = await getCollabRoom(idCheck.data, clientId, clientName);
  if (!room) {
    return NextResponse.json(
      { error: "Collaboration room not found or expired." },
      { status: 404, headers: { "X-Request-Id": requestId } }
    );
  }

  return NextResponse.json(
    { room, requestId },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
      },
    }
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const ip = extractClientIp(request);
  const rl = checkRateLimit(`collab-sync:${ip}`, 180, 60_000);

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Sync rate limit reached. Slow down rapid updates." },
      { status: 429, headers: { "X-Request-Id": requestId } }
    );
  }

  const { roomId } = await context.params;
  const idCheck = RoomIdParamSchema.safeParse(roomId);
  if (!idCheck.success) {
    return NextResponse.json(
      { error: "Invalid room identifier." },
      { status: 400, headers: { "X-Request-Id": requestId } }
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

  const parsed = CollabSyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid sync payload.",
        details: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const result = await syncCollabRoom({
    roomId: idCheck.data,
    clientId: parsed.data.clientId,
    clientName: parsed.data.clientName,
    baseRevision: parsed.data.baseRevision,
    state: parsed.data.state,
    comment: parsed.data.comment,
    resolveCommentId: parsed.data.resolveCommentId,
  });

  if (!result) {
    return NextResponse.json(
      { error: "Collaboration room not found or expired." },
      { status: 404, headers: { "X-Request-Id": requestId } }
    );
  }

  logger.info(
    {
      requestId,
      roomId: idCheck.data,
      revision: result.room.revision,
      conflict: result.conflict,
    },
    "Collaboration room synced"
  );

  return NextResponse.json(
    { room: result.room, conflict: result.conflict, requestId },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    }
  );
}
