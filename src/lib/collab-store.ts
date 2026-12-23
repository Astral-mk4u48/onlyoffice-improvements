import crypto from "crypto";
import { logger, registerGracefulShutdown } from "./logger";
import type { CommentItem, Participant, WorkspaceMode, WorkspaceState } from "./schemas";

export interface CollabRoom {
  roomId: string;
  revision: number;
  updatedAt: number;
  state: WorkspaceState;
  participants: Participant[];
}

const ROOM_TTL_SECONDS = 6 * 60 * 60;
const PARTICIPANT_TTL_MS = 45_000;
const MAX_MEMORY_ROOMS = 200;

// Module-scoped fallback store when Upstash Redis credentials are not configured.
const memoryStore = new Map<string, CollabRoom>();

registerGracefulShutdown(() => {
  memoryStore.clear();
});

function hasUpstashConfig(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

async function upstashCommand<T>(command: string[]): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Upstash REST request failed with status ${response.status}`);
  }
  const data = (await response.json()) as { result: T };
  return data.result;
}

function pruneParticipants(participants: Participant[], now: number): Participant[] {
  return participants.filter((p) => now - p.lastSeen <= PARTICIPANT_TTL_MS);
}

function upsertParticipant(
  participants: Participant[],
  clientId: string,
  name: string,
  mode: WorkspaceMode,
  now: number
): Participant[] {
  const active = pruneParticipants(participants, now).filter(
    (p) => p.clientId !== clientId
  );
  active.push({ clientId, name, mode, lastSeen: now });
  return active;
}

async function readRoom(roomId: string): Promise<CollabRoom | null> {
  if (hasUpstashConfig()) {
    try {
      const raw = await upstashCommand<string | null>(["GET", `oo:room:${roomId}`]);
      if (!raw) return null;
      return JSON.parse(raw) as CollabRoom;
    } catch (err) {
      logger.warn({ err, roomId }, "Upstash GET failed; falling back to memory store");
    }
  }
  return memoryStore.get(roomId) ?? null;
}

async function writeRoom(room: CollabRoom): Promise<void> {
  if (hasUpstashConfig()) {
    try {
      await upstashCommand([
        "SETEX",
        `oo:room:${room.roomId}`,
        String(ROOM_TTL_SECONDS),
        JSON.stringify(room),
      ]);
      return;
    } catch (err) {
      logger.warn({ err, roomId: room.roomId }, "Upstash SETEX failed; writing to memory store");
    }
  }

  if (memoryStore.size >= MAX_MEMORY_ROOMS && !memoryStore.has(room.roomId)) {
    const oldest = memoryStore.keys().next().value;
    if (oldest) memoryStore.delete(oldest);
  }
  memoryStore.set(room.roomId, room);
}

export function generateRoomId(): string {
  const chunk = crypto.randomBytes(4).toString("hex");
  return `doc-${chunk}`;
}

export async function createCollabRoom(
  clientId: string,
  clientName: string,
  state: WorkspaceState
): Promise<CollabRoom> {
  const now = Date.now();
  const room: CollabRoom = {
    roomId: generateRoomId(),
    revision: 1,
    updatedAt: now,
    state,
    participants: [
      {
        clientId,
        name: clientName,
        mode: state.mode,
        lastSeen: now,
      },
    ],
  };
  await writeRoom(room);
  return room;
}

export async function getCollabRoom(
  roomId: string,
  clientId?: string,
  clientName?: string
): Promise<CollabRoom | null> {
  const room = await readRoom(roomId);
  if (!room) return null;

  const now = Date.now();
  if (clientId && clientName) {
    room.participants = upsertParticipant(
      room.participants,
      clientId,
      clientName,
      room.state.mode,
      now
    );
    await writeRoom(room);
  } else {
    room.participants = pruneParticipants(room.participants, now);
  }
  return room;
}

export interface SyncRoomInput {
  roomId: string;
  clientId: string;
  clientName: string;
  baseRevision: number;
  state?: WorkspaceState;
  comment?: { author: string; body: string; mode: WorkspaceMode };
  resolveCommentId?: string;
}

export interface SyncRoomResult {
  room: CollabRoom;
  conflict: boolean;
}

export async function syncCollabRoom(input: SyncRoomInput): Promise<SyncRoomResult | null> {
  const room = await readRoom(input.roomId);
  if (!room) return null;

  const now = Date.now();
  let mutated = false;
  let conflict = false;

  if (input.state) {
    // Allow newer revisions cleanly; flag stale writes without dropping peer updates.
    if (input.baseRevision < room.revision) {
      conflict = true;
    } else {
      room.state = {
        ...input.state,
        comments: room.state.comments,
      };
      mutated = true;
    }
  }

  if (input.comment) {
    const newComment: CommentItem = {
      id: `cmt-${crypto.randomBytes(4).toString("hex")}`,
      author: input.comment.author,
      body: input.comment.body,
      mode: input.comment.mode,
      createdAt: new Date(now).toISOString(),
      resolved: false,
    };
    room.state.comments = [newComment, ...room.state.comments].slice(0, 200);
    mutated = true;
  }

  if (input.resolveCommentId) {
    room.state.comments = room.state.comments.map((c) =>
      c.id === input.resolveCommentId ? { ...c, resolved: !c.resolved } : c
    );
    mutated = true;
  }

  if (mutated) {
    room.revision += 1;
    room.updatedAt = now;
  }

  room.participants = upsertParticipant(
    room.participants,
    input.clientId,
    input.clientName,
    input.state?.mode ?? room.state.mode,
    now
  );

  await writeRoom(room);
  return { room, conflict };
}

export async function checkStoreHealth(): Promise<{
  backend: "upstash-redis" | "memory";
  healthy: boolean;
  activeRooms: number;
}> {
  if (hasUpstashConfig()) {
    try {
      const pong = await upstashCommand<string>(["PING"]);
      return {
        backend: "upstash-redis",
        healthy: pong === "PONG",
        activeRooms: memoryStore.size,
      };
    } catch {
      return {
        backend: "upstash-redis",
        healthy: false,
        activeRooms: memoryStore.size,
      };
    }
  }

  return {
    backend: "memory",
    healthy: true,
    activeRooms: memoryStore.size,
  };
}
