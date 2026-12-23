import { NextResponse } from "next/server";
import { generateExportArtifact } from "@/lib/exporters";
import { createRequestId, logger } from "@/lib/logger";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { ExportRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const requestId = createRequestId();
  const ip = extractClientIp(request);
  const rl = checkRateLimit(`export:${ip}`, 45, 60_000);

  if (!rl.allowed) {
    logger.warn({ requestId, ip }, "Export rate limit exceeded");
    return NextResponse.json(
      { error: "Export rate limit exceeded. Wait a moment before retrying." },
      {
        status: 429,
        headers: {
          "X-Request-Id": requestId,
          "X-RateLimit-Remaining": "0",
        },
      }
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

  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    logger.warn(
      { requestId, issues: parsed.error.issues },
      "Export request validation failed"
    );
    return NextResponse.json(
      {
        error: "Invalid export payload.",
        details: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  try {
    const artifact = await generateExportArtifact(parsed.data);
    logger.info(
      {
        requestId,
        mode: parsed.data.mode,
        format: parsed.data.format,
        bytes: artifact.byteLength,
      },
      "Export artifact generated"
    );

    const payload = Buffer.from(artifact.bytes);
    return new NextResponse(payload, {
      status: 200,
      headers: {
        "Content-Type": artifact.contentType,
        "Content-Disposition": `attachment; filename="${artifact.filename}"`,
        "Content-Length": String(artifact.byteLength),
        "Cache-Control": "no-store",
        "X-Export-Filename": artifact.filename,
        "X-Request-Id": requestId,
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed.";
    logger.error({ requestId, err }, "Export generation error");
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }
}
