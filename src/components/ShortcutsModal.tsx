"use client";

import { useEffect, useRef } from "react";
import { IconKeyboard, IconX } from "@tabler/icons-react";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    group: "Workspace & Export",
    items: [
      { keys: ["Ctrl", "E"], description: "Export active file to PDF" },
      { keys: ["Ctrl", "S"], description: "Save snapshot & sync room" },
      { keys: ["Ctrl", "Shift", "C"], description: "Open or toggle Collaborate panel" },
      { keys: ["Alt", "1 / 2 / 3"], description: "Switch Document, Spreadsheet, or Presentation" },
      { keys: ["?"], description: "Open keyboard shortcuts reference" },
      { keys: ["Esc"], description: "Close active modal, drawer, or presentation" },
    ],
  },
  {
    group: "Document Formatting",
    items: [
      { keys: ["Ctrl", "B"], description: "Toggle bold formatting on selection" },
      { keys: ["Ctrl", "I"], description: "Toggle italic formatting on selection" },
      { keys: ["Ctrl", "U"], description: "Toggle underline formatting on selection" },
      { keys: ["Ctrl", "F"], description: "Toggle Find & Replace bar" },
      { keys: ["Ctrl", "Z"], description: "Undo last document change" },
      { keys: ["Ctrl", "Y"], description: "Redo last document change" },
    ],
  },
  {
    group: "Spreadsheet & Slides",
    items: [
      { keys: ["Arrows"], description: "Move between spreadsheet cells or slides" },
      { keys: ["Enter"], description: "Commit cell formula or move down a row" },
      { keys: ["Tab"], description: "Move focus to next column cell" },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-lg border border-border bg-surface shadow-overlay transition-all duration-150 ease-out">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            <IconKeyboard size={18} stroke={1.5} className="text-accent" />
            <h2 id="shortcuts-modal-title" className="text-base font-semibold text-ink">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-subtle hover:text-ink"
          >
            <IconX size={18} stroke={1.5} />
          </button>
        </div>

        <div className="max-h-[70svh] space-y-6 overflow-y-auto px-6 py-4">
          {SHORTCUT_GROUPS.map((section) => (
            <div key={section.group} className="space-y-2">
              <h3 className="text-xs font-semibold text-ink-muted">{section.group}</h3>
              <div className="divide-y divide-border rounded-md border border-border">
                {section.items.map((item) => (
                  <div
                    key={item.description}
                    className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm"
                  >
                    <span className="text-ink-secondary">{item.description}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-xs border border-border-strong bg-surface-subtle px-2 py-0.5 font-mono text-xs font-medium text-ink"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-border px-6 py-3 text-xs text-ink-muted">
          <span>Use Cmd in place of Ctrl on macOS.</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] whitespace-nowrap rounded-md border border-border px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
