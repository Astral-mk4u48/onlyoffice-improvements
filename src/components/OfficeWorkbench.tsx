"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconAlertTriangle,
  IconCheck,
  IconFileExport,
  IconFileText,
  IconKeyboard,
  IconPresentation,
  IconTable,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import {
  createInitialWorkspaceState,
  DOCUMENT_PRESET,
  PRESENTATION_PRESET,
  SPREADSHEET_PRESET,
} from "@/lib/presets";
import type {
  ExportFormat,
  Participant,
  WorkspaceMode,
  WorkspaceState,
} from "@/lib/schemas";
import { BrandMark } from "./BrandMark";
import { CollaborateDrawer } from "./CollaborateDrawer";
import { DocumentEditor } from "./DocumentEditor";
import { PresentationEditor } from "./PresentationEditor";
import { ShortcutsModal } from "./ShortcutsModal";
import { SpreadsheetEditor } from "./SpreadsheetEditor";

interface RoomResponse {
  room: {
    roomId: string;
    revision: number;
    updatedAt: number;
    state: WorkspaceState;
    participants: Participant[];
  };
  conflict?: boolean;
}

const MODE_TABS: Array<{
  id: WorkspaceMode;
  label: string;
  icon: typeof IconFileText;
}> = [
  { id: "document", label: "Document", icon: IconFileText },
  { id: "spreadsheet", label: "Spreadsheet", icon: IconTable },
  { id: "presentation", label: "Presentation", icon: IconPresentation },
];

function createClientId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `cli-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `cli-${Math.random().toString(36).slice(2, 10)}`;
}

export function OfficeWorkbench() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createInitialWorkspaceState()
  );
  const [baselineDocHtml, setBaselineDocHtml] = useState<string>(
    DOCUMENT_PRESET.html
  );
  const [collabOpen, setCollabOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [clientId] = useState<string>(() => createClientId());
  const [clientName, setClientName] = useState("Pavan");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "connecting" | "synced" | "conflict" | "error"
  >("idle");
  const [loadingRoom, setLoadingRoom] = useState(false);

  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(
    null
  );
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  const channelRef = useRef<BroadcastChannel | null>(null);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice || notice.type === "error") return;
    const timer = setTimeout(() => setNotice(null), 3600);
    return () => clearTimeout(timer);
  }, [notice]);

  const broadcastLocalState = useCallback(
    (nextState: WorkspaceState, nextRevision: number) => {
      if (!channelRef.current) return;
      channelRef.current.postMessage({
        type: "state-update",
        senderId: clientId,
        revision: nextRevision,
        state: nextState,
      });
    },
    [clientId]
  );

  const fetchRoomState = useCallback(
    async (targetRoomId: string, silent = false) => {
      if (!silent) setLoadingRoom(true);
      try {
        const params = new URLSearchParams({
          clientId,
          clientName: clientName.trim() || "Pavan",
        });
        const res = await fetch(
          `/api/collab/${encodeURIComponent(targetRoomId)}?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error ?? "Unable to load collaboration room.");
        }
        const data = (await res.json()) as RoomResponse;
        setRoomId(data.room.roomId);
        setParticipants(data.room.participants);
        setSyncStatus("synced");
        if (data.room.revision > revisionRef.current) {
          setRevision(data.room.revision);
          setWorkspace(data.room.state);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to connect to room.";
        setSyncStatus("error");
        if (!silent) showNotice("error", msg);
      } finally {
        if (!silent) setLoadingRoom(false);
      }
    },
    [clientId, clientName, showNotice]
  );

  const startRoom = useCallback(async () => {
    setSyncStatus("connecting");
    try {
      const res = await fetch("/api/collab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          clientName: clientName.trim() || "Pavan",
          state: workspaceRef.current,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error ?? "Failed to create collaboration room.");
      }
      const data = (await res.json()) as RoomResponse;
      setRoomId(data.room.roomId);
      setRevision(data.room.revision);
      setParticipants(data.room.participants);
      setSyncStatus("synced");

      const url = new URL(window.location.href);
      url.searchParams.set("room", data.room.roomId);
      window.history.replaceState({}, "", url.toString());
      showNotice("success", `Live collaboration active in room ${data.room.roomId}.`);
    } catch (err) {
      setSyncStatus("error");
      showNotice(
        "error",
        err instanceof Error ? err.message : "Could not start room."
      );
    }
  }, [clientId, clientName, showNotice]);

  const joinRoom = useCallback(
    async (targetId: string) => {
      setSyncStatus("connecting");
      revisionRef.current = 0;
      setRevision(0);
      await fetchRoomState(targetId, false);
      const url = new URL(window.location.href);
      url.searchParams.set("room", targetId);
      window.history.replaceState({}, "", url.toString());
      setCollabOpen(true);
    },
    [fetchRoomState]
  );

  const leaveRoom = useCallback(() => {
    setRoomId(null);
    setRevision(0);
    setParticipants([]);
    setSyncStatus("idle");
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    window.history.replaceState({}, "", url.toString());
    showNotice("success", "Left collaboration room. Continuing in local mode.");
  }, [showNotice]);

  const pushStateToRoom = useCallback(
    async (nextState: WorkspaceState) => {
      if (!roomId) return;
      try {
        const res = await fetch(`/api/collab/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            clientName: clientName.trim() || "Pavan",
            baseRevision: revisionRef.current,
            state: nextState,
          }),
        });
        if (!res.ok) {
          setSyncStatus("error");
          return;
        }
        const data = (await res.json()) as RoomResponse;
        setParticipants(data.room.participants);
        if (data.conflict) {
          setSyncStatus("conflict");
          setRevision(data.room.revision);
          setWorkspace(data.room.state);
          showNotice(
            "error",
            "A peer saved a newer revision. Synced latest room state to avoid overwriting their edits."
          );
        } else {
          setRevision(data.room.revision);
          setSyncStatus("synced");
          broadcastLocalState(data.room.state, data.room.revision);
        }
      } catch {
        setSyncStatus("error");
      }
    },
    [roomId, clientId, clientName, broadcastLocalState, showNotice]
  );

  const scheduleSync = useCallback(
    (nextState: WorkspaceState) => {
      if (!roomId) return;
      broadcastLocalState(nextState, revisionRef.current);
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(() => {
        void pushStateToRoom(nextState);
      }, 380);
    },
    [roomId, broadcastLocalState, pushStateToRoom]
  );

  const updateWorkspace = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        scheduleSync(next);
        return next;
      });
    },
    [scheduleSync]
  );

  // Auto-join room from URL ?room=<id> on initial mount.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialRoom = params.get("room");
    if (initialRoom && /^[a-z0-9-]{4,32}$/.test(initialRoom)) {
      setCollabOpen(true);
      void fetchRoomState(initialRoom, false);
    }
  }, [fetchRoomState]);

  // Wire instant cross-tab BroadcastChannel + periodic server poll when in a room.
  useEffect(() => {
    if (!roomId) return;

    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(`onlyoffice-enhancements-${roomId}`)
        : null;
    channelRef.current = channel;

    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        const payload = event.data as {
          type?: string;
          senderId?: string;
          revision?: number;
          state?: WorkspaceState;
        };
        if (
          payload.type === "state-update" &&
          payload.senderId !== clientId &&
          payload.state
        ) {
          setWorkspace(payload.state);
          if (typeof payload.revision === "number" && payload.revision > revisionRef.current) {
            setRevision(payload.revision);
          }
          setSyncStatus("synced");
        }
      };
    }

    const pollInterval = setInterval(() => {
      void fetchRoomState(roomId, true);
    }, 2800);

    return () => {
      clearInterval(pollInterval);
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      channel?.close();
      channelRef.current = null;
    };
  }, [roomId, clientId, fetchRoomState]);

  const handleCollaborateClick = async () => {
    if (!collabOpen) {
      setCollabOpen(true);
      if (!roomId) {
        await startRoom();
      }
    } else {
      setCollabOpen(false);
    }
  };

  const handleAddComment = async (body: string) => {
    const author = clientName.trim() || "Pavan";
    if (roomId) {
      try {
        const res = await fetch(`/api/collab/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            clientName: author,
            baseRevision: revisionRef.current,
            comment: { author, body, mode: workspace.mode },
          }),
        });
        if (!res.ok) throw new Error("Failed to post note.");
        const data = (await res.json()) as RoomResponse;
        setRevision(data.room.revision);
        setWorkspace(data.room.state);
        broadcastLocalState(data.room.state, data.room.revision);
      } catch (err) {
        showNotice(
          "error",
          err instanceof Error ? err.message : "Could not save review note."
        );
      }
    } else {
      setWorkspace((prev) => ({
        ...prev,
        comments: [
          {
            id: `cmt-${Date.now()}`,
            author,
            body,
            mode: prev.mode,
            createdAt: new Date().toISOString(),
            resolved: false,
          },
          ...prev.comments,
        ],
      }));
    }
  };

  const handleToggleResolveComment = async (commentId: string) => {
    const author = clientName.trim() || "Pavan";
    if (roomId) {
      try {
        const res = await fetch(`/api/collab/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            clientName: author,
            baseRevision: revisionRef.current,
            resolveCommentId: commentId,
          }),
        });
        if (!res.ok) throw new Error("Failed to update note.");
        const data = (await res.json()) as RoomResponse;
        setRevision(data.room.revision);
        setWorkspace(data.room.state);
        broadcastLocalState(data.room.state, data.room.revision);
      } catch {
        showNotice("error", "Could not update review note status.");
      }
    } else {
      setWorkspace((prev) => ({
        ...prev,
        comments: prev.comments.map((c) =>
          c.id === commentId ? { ...c, resolved: !c.resolved } : c
        ),
      }));
    }
  };

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      setExportingFormat(format);
      try {
        const current = workspaceRef.current;
        const payload =
          current.mode === "document"
            ? { mode: "document", format, document: current.document }
            : current.mode === "spreadsheet"
              ? { mode: "spreadsheet", format, spreadsheet: current.spreadsheet }
              : {
                  mode: "presentation",
                  format,
                  presentation: current.presentation,
                  includeSpeakerNotes: true,
                };

        const res = await fetch("/api/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errJson.error ?? `Export failed (${res.status}).`);
        }

        const blob = await res.blob();
        const filename =
          res.headers.get("x-export-filename") ?? `export.${format}`;
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

        const kb = (blob.size / 1024).toFixed(1);
        showNotice("success", `Exported ${filename} (${kb} KB).`);
      } catch (err) {
        showNotice(
          "error",
          err instanceof Error ? err.message : "Unable to export file."
        );
      } finally {
        setExportingFormat(null);
      }
    },
    [showNotice]
  );

  // Global keyboard shortcuts (?, Ctrl+E, Ctrl+S, Ctrl+Shift+C, Alt+1/2/3, Esc).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (e.key === "?" && !isEditingText && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (collabOpen) {
          setCollabOpen(false);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        void handleExport("pdf");
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setBaselineDocHtml(workspaceRef.current.document.html);
        if (roomId) {
          void pushStateToRoom(workspaceRef.current);
          showNotice("success", "Baseline snapshot saved and room synced.");
        } else {
          showNotice("success", "Baseline snapshot updated locally.");
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCollabOpen((prev) => !prev);
        return;
      }

      if (e.altKey && (e.key === "1" || e.key === "2" || e.key === "3")) {
        e.preventDefault();
        const nextMode: WorkspaceMode =
          e.key === "1" ? "document" : e.key === "2" ? "spreadsheet" : "presentation";
        updateWorkspace((prev) => ({ ...prev, mode: nextMode }));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    collabOpen,
    shortcutsOpen,
    roomId,
    handleExport,
    pushStateToRoom,
    showNotice,
    updateWorkspace,
  ]);

  const activeTitle =
    workspace.mode === "document"
      ? workspace.document.title
      : workspace.mode === "spreadsheet"
        ? workspace.spreadsheet.title
        : workspace.presentation.title;

  const setActiveTitle = (nextTitle: string) => {
    updateWorkspace((prev) => {
      if (prev.mode === "document") {
        return { ...prev, document: { ...prev.document, title: nextTitle } };
      }
      if (prev.mode === "spreadsheet") {
        return { ...prev, spreadsheet: { ...prev.spreadsheet, title: nextTitle } };
      }
      return {
        ...prev,
        presentation: { ...prev.presentation, title: nextTitle },
      };
    });
  };

  return (
    <div className="flex min-h-[100svh] flex-col bg-canvas text-ink">
      {/* Top Application Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
          {/* Left: Brand + Document Title */}
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-2">
                <span className="whitespace-nowrap text-sm font-bold tracking-tight text-ink">
                  OnlyOffice Enhancements
                </span>
                {roomId && (
                  <span className="hidden rounded-xs border border-accent-border bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] font-medium text-accent sm:inline-block">
                    {roomId}
                  </span>
                )}
              </div>
              <input
                type="text"
                aria-label="Active file title"
                value={activeTitle}
                onChange={(e) => setActiveTitle(e.target.value)}
                className="w-40 truncate rounded-xs bg-transparent text-xs text-ink-muted outline-none focus:bg-canvas focus:px-1 focus:text-ink sm:w-64"
              />
            </div>
          </div>

          {/* Center: Mode Switcher Tabs */}
          <nav
            aria-label="Workspace document type"
            className="order-3 flex w-full items-center gap-1 rounded-md border border-border bg-canvas p-1 sm:order-2 sm:w-auto"
          >
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = workspace.mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => updateWorkspace((prev) => ({ ...prev, mode: tab.id }))}
                  className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 text-xs font-medium transition-colors duration-150 sm:flex-none ${
                    active
                      ? "bg-surface text-accent shadow-sheet"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Icon size={16} stroke={1.5} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Collaborate, Export PDF, Shortcuts */}
          <div className="order-2 flex items-center gap-2 sm:order-3">
            <button
              type="button"
              onClick={() => void handleCollaborateClick()}
              className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-semibold transition-colors duration-150 ${
                roomId || collabOpen
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-border bg-surface text-ink hover:bg-surface-subtle"
              }`}
            >
              <IconUsers size={16} stroke={1.5} />
              <span>Collaborate</span>
              {roomId && participants.length > 0 && (
                <span className="rounded-xs bg-accent px-1.5 py-0.5 font-mono text-[10px] text-on-accent">
                  {participants.length}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport("pdf")}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-3.5 text-xs font-semibold text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
            >
              <IconFileExport size={16} stroke={1.5} />
              <span>{exportingFormat === "pdf" ? "Exporting..." : "Export PDF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard Shortcuts (?)"
              aria-label="Open keyboard shortcuts"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border bg-surface text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle hover:text-ink"
            >
              <IconKeyboard size={17} stroke={1.5} />
            </button>
          </div>
        </div>
      </header>

      {/* Status & Error Feedback Banner */}
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`border-b px-4 py-2 text-xs ${
            notice.type === "error"
              ? "border-danger/30 bg-danger-soft text-danger"
              : "border-success/30 bg-success-soft text-success"
          }`}
        >
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-medium">
              {notice.type === "error" ? (
                <IconAlertTriangle size={15} stroke={1.5} />
              ) : (
                <IconCheck size={15} stroke={1.5} />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-sm hover:bg-ink/5"
            >
              <IconX size={14} stroke={1.5} />
            </button>
          </div>
        </div>
      )}

      {/* Main Workbench Area */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-3 py-4 sm:px-4 lg:flex-row">
        {loadingRoom ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-border bg-surface p-12 text-sm text-ink-muted">
            Connecting to collaboration room and loading latest revision...
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col">
            {workspace.mode === "document" && (
              <DocumentEditor
                document={workspace.document}
                baselineHtml={baselineDocHtml}
                onChange={(nextDoc) =>
                  updateWorkspace((prev) => ({ ...prev, document: nextDoc }))
                }
                onAcceptBaseline={() => {
                  setBaselineDocHtml(workspace.document.html);
                  showNotice("success", "Saved current draft as track-changes baseline.");
                }}
                onResetPreset={() => {
                  const preset = structuredClone(DOCUMENT_PRESET);
                  setBaselineDocHtml(preset.html);
                  updateWorkspace((prev) => ({ ...prev, document: preset }));
                  showNotice("success", "Restored PostgreSQL 16 Migration Runbook preset.");
                }}
                onNotifyError={(msg) => showNotice("error", msg)}
              />
            )}

            {workspace.mode === "spreadsheet" && (
              <SpreadsheetEditor
                spreadsheet={workspace.spreadsheet}
                onChange={(nextSheet) =>
                  updateWorkspace((prev) => ({ ...prev, spreadsheet: nextSheet }))
                }
                onResetPreset={() => {
                  updateWorkspace((prev) => ({
                    ...prev,
                    spreadsheet: structuredClone(SPREADSHEET_PRESET),
                  }));
                  showNotice("success", "Restored Q3 Infrastructure Cost Ledger preset.");
                }}
                onNotifyError={(msg) => showNotice("error", msg)}
              />
            )}

            {workspace.mode === "presentation" && (
              <PresentationEditor
                presentation={workspace.presentation}
                onChange={(nextDeck) =>
                  updateWorkspace((prev) => ({ ...prev, presentation: nextDeck }))
                }
                onResetPreset={() => {
                  updateWorkspace((prev) => ({
                    ...prev,
                    presentation: structuredClone(PRESENTATION_PRESET),
                  }));
                  showNotice("success", "Restored LibreOffice to OnlyOffice Migration Brief deck.");
                }}
              />
            )}
          </div>
        )}

        <CollaborateDrawer
          open={collabOpen}
          onClose={() => setCollabOpen(false)}
          mode={workspace.mode}
          roomId={roomId}
          revision={revision}
          syncStatus={syncStatus}
          clientName={clientName}
          onClientNameChange={setClientName}
          participants={participants}
          comments={workspace.comments}
          onStartRoom={startRoom}
          onJoinRoom={joinRoom}
          onLeaveRoom={leaveRoom}
          onSyncNow={() => (roomId ? fetchRoomState(roomId, false) : Promise.resolve())}
          onAddComment={handleAddComment}
          onToggleResolveComment={handleToggleResolveComment}
          onExportFormat={handleExport}
          exportingFormat={exportingFormat}
        />
      </main>

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
