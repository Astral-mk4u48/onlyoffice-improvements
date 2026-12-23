"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBold,
  IconCode,
  IconFileImport,
  IconGitCompare,
  IconH1,
  IconH2,
  IconHighlight,
  IconItalic,
  IconList,
  IconListNumbers,
  IconMarkdown,
  IconQuote,
  IconRefresh,
  IconSearch,
  IconTablePlus,
  IconTrash,
  IconUnderline,
} from "@tabler/icons-react";
import {
  computeDocumentMetrics,
  computeLineDiff,
  htmlToMarkdown,
  markdownToHtml,
  sanitizeDocumentHtml,
  stripHtmlTags,
} from "@/lib/document-utils";
import type { DocumentPayload, MarginPreset, PageSize } from "@/lib/schemas";

interface DocumentEditorProps {
  document: DocumentPayload;
  baselineHtml: string;
  onChange: (next: DocumentPayload) => void;
  onAcceptBaseline: () => void;
  onResetPreset: () => void;
  onNotifyError: (msg: string) => void;
}

type DocViewMode = "editor" | "markdown" | "diff";

export function DocumentEditor({
  document: doc,
  baselineHtml,
  onChange,
  onAcceptBaseline,
  onResetPreset,
  onNotifyError,
}: DocumentEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useState<DocViewMode>("editor");
  const [markdownDraft, setMarkdownDraft] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [replaceCount, setReplaceCount] = useState<number | null>(null);
  const lastAppliedHtmlRef = useRef<string>(doc.html);

  // Sync external room updates into the contentEditable DOM without resetting user caret on local typing.
  useEffect(() => {
    const el = editorRef.current;
    if (!el || viewMode !== "editor") return;
    if (doc.html !== lastAppliedHtmlRef.current && el.innerHTML !== doc.html) {
      el.innerHTML = doc.html;
      lastAppliedHtmlRef.current = doc.html;
    }
  }, [doc.html, viewMode]);

  useEffect(() => {
    if (viewMode === "editor" && editorRef.current) {
      editorRef.current.innerHTML = doc.html;
      lastAppliedHtmlRef.current = doc.html;
    }
    if (viewMode === "markdown") {
      setMarkdownDraft(htmlToMarkdown(doc.html));
    }
  }, [viewMode, doc.html]);

  // Ctrl+F toggles inline find and replace when document editor is active.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFindOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const metrics = useMemo(() => computeDocumentMetrics(doc.html), [doc.html]);
  const diffLines = useMemo(() => {
    if (viewMode !== "diff") return [];
    return computeLineDiff(stripHtmlTags(baselineHtml), stripHtmlTags(doc.html));
  }, [baselineHtml, doc.html, viewMode]);

  const diffStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const line of diffLines) {
      if (line.type === "added") added += 1;
      if (line.type === "removed") removed += 1;
    }
    return { added, removed };
  }, [diffLines]);

  const commitEditorHtml = () => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeDocumentHtml(el.innerHTML);
    lastAppliedHtmlRef.current = clean;
    onChange({ ...doc, html: clean });
  };

  const runCommand = (command: string, value?: string) => {
    if (viewMode !== "editor") {
      setViewMode("editor");
    }
    editorRef.current?.focus();
    window.document.execCommand(command, false, value);
    commitEditorHtml();
  };

  const insertSnippet = (snippetHtml: string) => {
    if (viewMode !== "editor") {
      setViewMode("editor");
    }
    editorRef.current?.focus();
    window.document.execCommand("insertHTML", false, snippetHtml);
    commitEditorHtml();
  };

  const handleInsertTable = () => {
    insertSnippet(
      `<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Notes</th></tr></thead><tbody><tr><td>Item A</td><td>Value</td><td>Ready</td></tr><tr><td>Item B</td><td>Value</td><td>Pending</td></tr></tbody></table><p></p>`
    );
  };

  const handleInsertCode = () => {
    insertSnippet(`<pre><code>// Add command or configuration snippet\n</code></pre><p></p>`);
  };

  const handleApplyHighlight = () => {
    const sel = window.getSelection();
    const selectedText = sel?.toString();
    if (!selectedText) return;
    insertSnippet(`<mark>${selectedText}</mark>`);
  };

  const handleReplaceAll = () => {
    if (!findQuery.trim()) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "gi");
    const matches = doc.html.match(regex);
    if (!matches || matches.length === 0) {
      setReplaceCount(0);
      return;
    }
    // Replace only text outside HTML tags.
    const replaced = doc.html.replace(/(<[^>]+>)|([^<]+)/g, (_full, tag: string, text: string) => {
      if (tag) return tag;
      return text.replace(regex, replaceQuery);
    });
    const clean = sanitizeDocumentHtml(replaced);
    lastAppliedHtmlRef.current = clean;
    if (editorRef.current) editorRef.current.innerHTML = clean;
    onChange({ ...doc, html: clean });
    setReplaceCount(matches.length);
  };

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 512_000) {
      onNotifyError("Imported document exceeds the 512 KB limit.");
      return;
    }
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const html = lower.endsWith(".html") || lower.endsWith(".htm")
        ? sanitizeDocumentHtml(text)
        : sanitizeDocumentHtml(markdownToHtml(text));
      const baseTitle = file.name.replace(/\.[^.]+$/, "");
      lastAppliedHtmlRef.current = html;
      if (editorRef.current) editorRef.current.innerHTML = html;
      onChange({ ...doc, title: baseTitle || doc.title, html });
      setViewMode("editor");
    } catch {
      onNotifyError("Unable to read the selected file.");
    }
  };

  const isEmpty = stripHtmlTags(doc.html).length === 0;
  const sheetPaddingClass =
    doc.margins === "narrow"
      ? "px-5 py-6 sm:px-8 sm:py-8"
      : doc.margins === "wide"
        ? "px-6 py-8 sm:px-16 sm:py-12"
        : "px-6 py-7 sm:px-12 sm:py-10";

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Formatting Ribbon */}
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          <div className="flex items-center gap-1 pr-2 sm:border-r sm:border-border">
            <ToolbarButton label="Undo (Ctrl+Z)" onClick={() => runCommand("undo")}>
              <IconArrowBackUp size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Redo (Ctrl+Y)" onClick={() => runCommand("redo")}>
              <IconArrowForwardUp size={16} stroke={1.5} />
            </ToolbarButton>
          </div>

          <div className="flex items-center gap-1 px-1 sm:border-r sm:border-border">
            <ToolbarButton label="Bold (Ctrl+B)" onClick={() => runCommand("bold")}>
              <IconBold size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Italic (Ctrl+I)" onClick={() => runCommand("italic")}>
              <IconItalic size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Underline (Ctrl+U)" onClick={() => runCommand("underline")}>
              <IconUnderline size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Highlight selection" onClick={handleApplyHighlight}>
              <IconHighlight size={16} stroke={1.5} />
            </ToolbarButton>
          </div>

          <div className="flex items-center gap-1 px-1 sm:border-r sm:border-border">
            <ToolbarButton label="Heading 1" onClick={() => runCommand("formatBlock", "H1")}>
              <IconH1 size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Heading 2" onClick={() => runCommand("formatBlock", "H2")}>
              <IconH2 size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Bullet List" onClick={() => runCommand("insertUnorderedList")}>
              <IconList size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Numbered List" onClick={() => runCommand("insertOrderedList")}>
              <IconListNumbers size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Blockquote" onClick={() => runCommand("formatBlock", "BLOCKQUOTE")}>
              <IconQuote size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Insert Code Block" onClick={handleInsertCode}>
              <IconCode size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Insert Table" onClick={handleInsertTable}>
              <IconTablePlus size={16} stroke={1.5} />
            </ToolbarButton>
          </div>

          <div className="flex items-center gap-1 px-1 sm:border-r sm:border-border">
            <ToolbarButton label="Align Left" onClick={() => runCommand("justifyLeft")}>
              <IconAlignLeft size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Align Center" onClick={() => runCommand("justifyCenter")}>
              <IconAlignCenter size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton label="Align Right" onClick={() => runCommand("justifyRight")}>
              <IconAlignRight size={16} stroke={1.5} />
            </ToolbarButton>
          </div>

          {/* Page Setup Controls */}
          <div className="flex flex-wrap items-center gap-2 px-1 sm:border-r sm:border-border">
            <select
              aria-label="Page size"
              value={doc.pageSize}
              onChange={(e) => onChange({ ...doc, pageSize: e.target.value as PageSize })}
              className="min-h-[40px] rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink"
            >
              <option value="A4">A4 Page</option>
              <option value="Letter">US Letter</option>
            </select>
            <select
              aria-label="Margin preset"
              value={doc.margins}
              onChange={(e) => onChange({ ...doc, margins: e.target.value as MarginPreset })}
              className="min-h-[40px] rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink"
            >
              <option value="normal">Normal Margins</option>
              <option value="narrow">Narrow Margins</option>
              <option value="wide">Wide Margins</option>
            </select>
            <select
              aria-label="Base font size"
              value={doc.fontSize}
              onChange={(e) => onChange({ ...doc, fontSize: Number(e.target.value) })}
              className="min-h-[40px] rounded-md border border-border bg-surface px-2.5 font-mono text-xs font-medium text-ink"
            >
              {[10, 11, 12, 13, 14, 16].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}pt
                </option>
              ))}
            </select>
          </div>

          {/* View Modes & Utilities */}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <ToolbarButton
              label="Find and Replace (Ctrl+F)"
              active={findOpen}
              onClick={() => setFindOpen((prev) => !prev)}
            >
              <IconSearch size={16} stroke={1.5} />
            </ToolbarButton>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === "markdown" ? "editor" : "markdown")}
              className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                viewMode === "markdown"
                  ? "bg-accent-soft text-accent"
                  : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <IconMarkdown size={16} stroke={1.5} />
              <span>Markdown</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === "diff" ? "editor" : "diff")}
              className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                viewMode === "diff"
                  ? "bg-accent-soft text-accent"
                  : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <IconGitCompare size={16} stroke={1.5} />
              <span>Track Changes</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.txt,.html,.htm"
              className="hidden"
              onChange={(e) => {
                void handleFileImport(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <ToolbarButton
              label="Import Markdown, HTML, or TXT file"
              onClick={() => fileInputRef.current?.click()}
            >
              <IconFileImport size={16} stroke={1.5} />
            </ToolbarButton>
            <ToolbarButton
              label="Clear Document"
              onClick={() => {
                lastAppliedHtmlRef.current = "";
                if (editorRef.current) editorRef.current.innerHTML = "";
                onChange({ ...doc, html: "" });
              }}
            >
              <IconTrash size={16} stroke={1.5} />
            </ToolbarButton>
          </div>
        </div>

        {/* Inline Find & Replace */}
        {findOpen && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
            <input
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setReplaceCount(null);
              }}
              placeholder="Find text..."
              aria-label="Find text"
              className="min-h-[40px] flex-1 rounded-md border border-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted"
            />
            <input
              type="text"
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              placeholder="Replace with..."
              aria-label="Replace with"
              className="min-h-[40px] flex-1 rounded-md border border-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={handleReplaceAll}
              className="min-h-[40px] whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
            >
              Replace All
            </button>
            {replaceCount !== null && (
              <span className="font-mono text-xs text-ink-muted">
                {replaceCount} replaced
              </span>
            )}
          </div>
        )}
      </div>

      {/* Elevated Drafting Paper Sheet */}
      <div className="mx-auto w-full max-w-[820px] flex-1">
        <div className="flex min-h-[540px] flex-col rounded-lg border border-border bg-surface shadow-sheet">
          {viewMode === "editor" && (
            <>
              {isEmpty ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-ink">Document sheet is empty</h2>
                    <p className="max-w-md text-sm text-ink-muted">
                      Start typing a fresh document, import a Markdown or HTML file, or restore the starter PostgreSQL runbook preset.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const starter = "<h1>Untitled Document</h1><p>Start writing here.</p>";
                        lastAppliedHtmlRef.current = starter;
                        onChange({ ...doc, html: starter });
                      }}
                      className="min-h-[40px] whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"
                    >
                      Start Blank Draft
                    </button>
                    <button
                      type="button"
                      onClick={onResetPreset}
                      className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
                    >
                      <IconRefresh size={16} stroke={1.5} />
                      <span>Restore Preset</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Document editor canvas"
                  onInput={commitEditorHtml}
                  style={{ fontSize: `${doc.fontSize + 4}px` }}
                  className={`doc-editor flex-1 outline-none ${sheetPaddingClass}`}
                />
              )}
            </>
          )}

          {viewMode === "markdown" && (
            <div className="flex flex-1 flex-col p-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">
                  Editing Markdown source syncs directly back to the rich document and PDF exporter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const converted = sanitizeDocumentHtml(markdownToHtml(markdownDraft));
                    lastAppliedHtmlRef.current = converted;
                    onChange({ ...doc, html: converted });
                    setViewMode("editor");
                  }}
                  className="min-h-[40px] whitespace-nowrap rounded-md bg-accent px-4 text-xs font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"
                >
                  Apply Markdown
                </button>
              </div>
              <textarea
                aria-label="Markdown source editor"
                value={markdownDraft}
                onChange={(e) => setMarkdownDraft(e.target.value)}
                className="min-h-[420px] w-full flex-1 resize-y rounded-md border border-border bg-canvas p-4 font-mono text-xs leading-relaxed text-ink"
              />
            </div>
          )}

          {viewMode === "diff" && (
            <div className="flex flex-1 flex-col p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-semibold text-ink">
                    Track Changes vs Saved Baseline
                  </h2>
                  <p className="font-mono text-xs text-ink-muted">
                    +{diffStats.added} added, -{diffStats.removed} removed lines
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onAcceptBaseline}
                    className="min-h-[40px] whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
                  >
                    Accept Current as Baseline
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("editor")}
                    className="min-h-[40px] whitespace-nowrap rounded-md bg-accent px-3 text-xs font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"
                  >
                    Return to Editor
                  </button>
                </div>
              </div>

              {diffStats.added === 0 && diffStats.removed === 0 ? (
                <div className="flex flex-1 items-center justify-center py-12 text-sm text-ink-muted">
                  No unaccepted revisions since the last saved baseline.
                </div>
              ) : (
                <div className="space-y-1 font-mono text-xs">
                  {diffLines.map((line, idx) => (
                    <div
                      key={`${line.type}-${idx}`}
                      className={`rounded-xs px-3 py-1.5 ${
                        line.type === "added"
                          ? "bg-success-soft text-success"
                          : line.type === "removed"
                            ? "bg-danger-soft text-danger line-through"
                            : "text-ink-muted"
                      }`}
                    >
                      <span className="mr-2 select-none font-semibold">
                        {line.type === "added" ? "+" : line.type === "removed" ? "-" : " "}
                      </span>
                      <span>{line.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sheet Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/60 px-4 py-2 font-mono text-xs text-ink-muted">
            <div className="flex flex-wrap items-center gap-3">
              <span>{metrics.words} words</span>
              <span>{metrics.characters} chars</span>
              <span>{metrics.readingMinutes} min read</span>
              <span>{metrics.headings.length} headings</span>
            </div>
            <div className="flex items-center gap-3">
              <span>
                {doc.pageSize} ({doc.margins})
              </span>
              <button
                type="button"
                onClick={onResetPreset}
                className="font-sans text-xs font-medium text-accent hover:underline"
              >
                Reset Preset
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md transition-colors duration-150 ${
        active
          ? "bg-accent-soft text-accent"
          : "text-ink-secondary hover:bg-surface-subtle hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
