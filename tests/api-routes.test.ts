import { describe, expect, it } from "vitest";
import { GET as getHealth } from "@/app/api/healthz/route";
import { POST as postExport } from "@/app/api/export/route";
import { POST as createCollab } from "@/app/api/collab/route";
import {
  GET as getCollab,
  PATCH as patchCollab,
} from "@/app/api/collab/[roomId]/route";
import {
  createInitialWorkspaceState,
  DOCUMENT_PRESET,
} from "@/lib/presets";

describe("API routes integration", () => {
  it("returns 200 on /api/healthz", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string; backend: string };
    expect(json.status).toBe("ok");
    expect(["memory", "upstash-redis"]).toContain(json.backend);
  });

  it("validates and streams a real PDF from POST /api/export", async () => {
    const badReq = new Request("http://localhost/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "document", format: "invalid-ext" }),
    });
    const badRes = await postExport(badReq);
    expect(badRes.status).toBe(400);

    const okReq = new Request("http://localhost/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "document",
        format: "pdf",
        document: DOCUMENT_PRESET,
      }),
    });
    const okRes = await postExport(okReq);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toBe("application/pdf");
    const buf = new Uint8Array(await okRes.arrayBuffer());
    expect(new TextDecoder().decode(buf.slice(0, 5))).toBe("%PDF-");
  });

  it("creates, reads, syncs, and detects conflicts in collaboration rooms", async () => {
    const initialState = createInitialWorkspaceState();
    const createReq = new Request("http://localhost/api/collab", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: "client-a",
        clientName: "Pavan",
        state: initialState,
      }),
    });
    const createRes = await createCollab(createReq);
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      room: { roomId: string; revision: number };
    };
    const roomId = created.room.roomId;
    expect(roomId).toMatch(/^doc-[a-f0-9]+$/);

    // Second peer joins via GET
    const getReq = new Request(
      `http://localhost/api/collab/${roomId}?clientId=client-b&clientName=Alex`
    );
    const getRes = await getCollab(getReq, { params: Promise.resolve({ roomId }) });
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as {
      room: { participants: Array<{ clientId: string }> };
    };
    expect(fetched.room.participants.length).toBe(2);

    // Peer A pushes an edit + comment
    const updatedState = structuredClone(initialState);
    updatedState.document.title = "PostgreSQL 16 Migration Runbook v2";
    const patchReq = new Request(`http://localhost/api/collab/${roomId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: "client-a",
        clientName: "Pavan",
        baseRevision: 1,
        state: updatedState,
        comment: {
          author: "Pavan",
          body: "Updated cutover window to 4 minutes.",
          mode: "document",
        },
      }),
    });
    const patchRes = await patchCollab(patchReq, {
      params: Promise.resolve({ roomId }),
    });
    expect(patchRes.status).toBe(200);
    const synced = (await patchRes.json()) as {
      room: { revision: number; state: { document: { title: string }; comments: unknown[] } };
      conflict: boolean;
    };
    expect(synced.conflict).toBe(false);
    expect(synced.room.revision).toBe(2);
    expect(synced.room.state.document.title).toBe("PostgreSQL 16 Migration Runbook v2");
    expect(synced.room.state.comments.length).toBe(2);

    // Stale write from Peer B flags conflict without silently clobbering
    const staleReq = new Request(`http://localhost/api/collab/${roomId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: "client-b",
        clientName: "Alex",
        baseRevision: 1,
        state: initialState,
      }),
    });
    const staleRes = await patchCollab(staleReq, {
      params: Promise.resolve({ roomId }),
    });
    const staleBody = (await staleRes.json()) as { conflict: boolean };
    expect(staleBody.conflict).toBe(true);
  });
});
