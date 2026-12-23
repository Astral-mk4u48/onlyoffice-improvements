"use client";

import { useState } from "react";
import {
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconLogout,
  IconMessagePlus,
  IconRefresh,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import type {
  CommentItem,
  ExportFormat,
  Participant,
  WorkspaceMode,
} from "@/lib/schemas";

interface CollaborateDrawerProps {
  open: boolean;
  onClose: () => void;
  mode: WorkspaceMode;
  roomId: string | null;
  revision: number;
  syncStatus: "idle" | "connecting" | "synced" | "conflict" | "error";
  clientName: string;
  onClientNameChange: (name: string) => void;
  participants: Participant[];
  comments: CommentItem[];
  onStartRoom: () => Promise<void>;
  onJoinRoom: (id: string) => Promise<void>;
  onLeaveRoom: () => void;
  onSyncNow: () => Promise<void>;
  onAddComment: (body: string) => Promise<void>;
  onToggleResolveComment: (commentId: string) => Promise<void>;
  onExportFormat: (format: ExportFormat) => Promise<void>;
  exportingFormat: ExportFormat | null;
}

export function CollaborateDrawer({
  open,
  onClose,
  mode,
  roomId,
  revision,
  syncStatus,
  clientName,
  onClientNameChange,
  participants,
  comments,
  onStartRoom,
  onJoinRoom,
  onLeaveRoom,
  onSyncNow,
  onAddComment,
  onToggleResolveComment,
  onExportFormat,
  exportingFormat,
}: CollaborateDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [shakeJoin, setShakeJoin] = useState(false);
  const [commentText, setCommentText] = useState("");

  if (!open) return null;

  const shareUrl =
    typeof window !== "undefined" && roomId
      ? `${window.location.origin}${window.location.pathname}?room=${roomId}`
      : "";

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = joinInput.trim().toLowerCase();
    if (!/^[a-z0-9-]{4,32}$/.test(trimmed)) {
      setJoinError("Room ID must be 4-32 lowercase letters, numbers, or hyphens.");
      setShakeJoin(true);
      setTimeout(() => setShakeJoin(false), 200);
      return;
    }
    setJoinError(null);
    await onJoinRoom(trimmed);
    setJoinInput("");
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    await onAddComment(trimmed);
    setCommentText("");
  };

  const modeExportFormats: Array<{ format: ExportFormat; label: string }> =
    mode === "document"
      ? [
          { format: "pdf", label: "Export PDF" },
          { format: "docx", label: "Export DOCX" },
          { format: "markdown", label: "Export Markdown" },
          { format: "html", label: "Export HTML" },
        ]
      : mode === "spreadsheet"
        ? [
            { format: "pdf", label: "Export PDF" },
            { format: "csv", label: "Export CSV" },
            { format: "markdown", label: "Export Markdown" },
            { format: "json", label: "Export JSON" },
          ]
        : [
            { format: "pdf", label: "Export PDF" },
            { format: "markdown", label: "Export Markdown" },
            { format: "json", label: "Export JSON" },
          ];

  return (
    <aside
      aria-label="Collaboration and export panel"
      className="flex w-full shrink-0 flex-col rounded-lg border border-border bg-surface shadow-sheet lg:w-[340px]"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <IconUsers size={18} stroke={1.5} className="text-accent" />
          <h2 className="text-sm font-semibold text-ink">Collaboration & Export</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close collaboration panel"
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-subtle hover:text-ink"
        >
          <IconX size={18} stroke={1.5} />
        </button>
      </div>

      <div className="flex flex-1 flex-col divide-y divide-border overflow-y-auto">
        {/* Session Controls */}
        <section className="space-y-3 p-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-muted">Your Display Name</span>
            <input
              type="text"
              maxLength={60}
              value={clientName}
              onChange={(e) => onClientNameChange(e.target.value)}
              className="min-h-[40px] w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink"
            />
          </label>

          {roomId ? (
            <div className="space-y-3 rounded-md border border-accent-border bg-accent-soft/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-ink-muted">Active Room</div>
                  <div className="font-mono text-sm font-semibold text-accent">{roomId}</div>
                </div>
                <span className="rounded-xs border border-border bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink">
                  {syncStatus === "connecting"
                    ? "Connecting..."
                    : syncStatus === "conflict"
                      ? `Conflict (rev ${revision})`
                      : syncStatus === "error"
                        ? "Sync error"
                        : `Synced rev ${revision}`}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-3 text-xs font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"
                >
                  {copied ? (
                    <>
                      <IconCheck size={15} stroke={1.5} />
                      <span>Copied Link</span>
                    </>
                  ) : (
                    <>
                      <IconCopy size={15} stroke={1.5} />
                      <span>Copy Room Link</span>
                    </>
                  )}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
                >
                  <IconExternalLink size={15} stroke={1.5} />
                  <span>Open Tab</span>
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium text-ink-secondary hover:bg-surface hover:text-ink"
                >
                  <IconRefresh size={14} stroke={1.5} />
                  <span>Pull Updates</span>
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium text-danger hover:bg-danger-soft"
                >
                  <IconLogout size={14} stroke={1.5} />
                  <span>Leave Room</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void onStartRoom()}
                disabled={syncStatus === "connecting"}
                className="min-h-[40px] w-full whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
              >
                {syncStatus === "connecting" ? "Starting Room..." : "Start Live Room"}
              </button>

              <form onSubmit={(e) => void handleJoinSubmit(e)} className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => {
                      setJoinInput(e.target.value);
                      setJoinError(null);
                    }}
                    placeholder="Join room ID (e.g. doc-9a2f1b)"
                    aria-label="Join room ID"
                    className={`min-h-[40px] flex-1 rounded-md border bg-canvas px-3 font-mono text-xs text-ink ${
                      joinError ? "border-danger" : "border-border"
                    } ${shakeJoin ? "animate-shake" : ""}`}
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    Join Room
                  </button>
                </div>
                {joinError && <p className="text-xs text-danger">{joinError}</p>}
              </form>
            </div>
          )}

          {/* Active Connected Participants */}
          {roomId && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-medium text-ink-muted">
                Connected Sessions ({participants.length})
              </div>
              <ul className="space-y-1">
                {participants.map((p) => (
                  <li
                    key={p.clientId}
                    className="flex items-center justify-between rounded-md border border-border bg-canvas px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-ink">{p.name}</span>
                    <span className="font-mono text-[11px] text-ink-muted">{p.mode}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-ink-muted">
                Open the room link in a second tab or another browser to verify live two-way sync.
              </p>
            </div>
          )}
        </section>

        {/* Export Formats */}
        <section className="space-y-2.5 p-4">
          <h3 className="text-xs font-semibold text-ink">Export Current {mode}</h3>
          <div className="grid grid-cols-2 gap-2">
            {modeExportFormats.map((item) => (
              <button
                key={item.format}
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void onExportFormat(item.format)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle disabled:opacity-50"
              >
                <IconDownload size={14} stroke={1.5} />
                <span>
                  {exportingFormat === item.format ? "Exporting..." : item.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Review Comments */}
        <section className="flex flex-1 flex-col space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-ink">
              Review Notes ({comments.length})
            </h3>
          </div>

          <form onSubmit={(e) => void handleCommentSubmit(e)} className="flex gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add review note..."
              aria-label="Add review note"
              className="min-h-[40px] flex-1 rounded-md border border-border bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted"
            />
            <button
              type="submit"
              aria-label="Post review note"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border bg-surface text-ink transition-colors duration-150 hover:bg-surface-subtle"
            >
              <IconMessagePlus size={16} stroke={1.5} />
            </button>
          </form>

          {comments.length === 0 ? (
            <p className="text-xs text-ink-muted">No review notes yet.</p>
          ) : (
            <ul className="space-y-2">
              {comments.map((cmt) => (
                <li
                  key={cmt.id}
                  className={`rounded-md border p-2.5 text-xs ${
                    cmt.resolved
                      ? "border-border bg-surface-subtle/60 text-ink-muted"
                      : "border-border bg-canvas text-ink"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{cmt.author}</span>
                    <button
                      type="button"
                      onClick={() => void onToggleResolveComment(cmt.id)}
                      className="font-mono text-[11px] font-medium text-accent hover:underline"
                    >
                      {cmt.resolved ? "Reopen" : "Resolve"}
                    </button>
                  </div>
                  <p className={cmt.resolved ? "line-through" : ""}>{cmt.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}
