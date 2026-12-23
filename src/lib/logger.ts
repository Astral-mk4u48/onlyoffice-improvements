import crypto from "crypto";
import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: {
    service: "onlyoffice-improvements",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createRequestId(): string {
  return crypto.randomBytes(6).toString("hex");
}

let shutdownRegistered = false;

export function registerGracefulShutdown(onShutdown?: () => Promise<void> | void): void {
  if (shutdownRegistered || typeof process === "undefined" || !process.on) return;
  shutdownRegistered = true;

  const handleSignal = async (signal: string) => {
    logger.info({ signal }, "Received shutdown signal; draining active handlers");
    try {
      await onShutdown?.();
      logger.info({ signal }, "Graceful shutdown cleanup completed");
    } catch (err) {
      logger.error({ err, signal }, "Error during graceful shutdown cleanup");
    }
  };

  process.once("SIGTERM", () => {
    void handleSignal("SIGTERM");
  });
  process.once("SIGINT", () => {
    void handleSignal("SIGINT");
  });
}
