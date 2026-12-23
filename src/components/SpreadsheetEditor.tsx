"use client";

import { useMemo, useRef, useState } from "react";
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconBold,
  IconColumnInsertRight,
  IconFileImport,
  IconFunction,
  IconRefresh,
  IconRowInsertBottom,
  IconTrash,
} from "@tabler/icons-react";
import { colIndexToLetter, evaluateSpreadsheet } from "@/lib/formula-engine";
import type { CellAlign, CellFormat, SpreadsheetCell, SpreadsheetPayload } from "@/lib/schemas";

interface SpreadsheetEditorProps {
  spreadsheet: SpreadsheetPayload;
  onChange: (next: SpreadsheetPayload) => void;
  onResetPreset: () => void;
  onNotifyError: (msg: string) => void;
}

export function SpreadsheetEditor({
  spreadsheet,
  onChange,
  onResetPreset,
  onNotifyError,
}: SpreadsheetEditorProps) {
  const [selected, setSelected] = useState<{ row: number; col: number }>({
    row: 0,
    col: 4,
  });
  const csvInputRef = useRef<HTMLInputElement>(null);

  const evaluated = useMemo(
    () => evaluateSpreadsheet(spreadsheet.rows),
    [spreadsheet.rows]
  );

  const safeRow = Math.min(selected.row, Math.max(0, spreadsheet.rows.length - 1));
  const safeCol = Math.min(selected.col, Math.max(0, spreadsheet.columns.length - 1));
  const activeCell = spreadsheet.rows[safeRow]?.[safeCol] ?? { raw: "" };
  const activeEval = evaluated[safeRow]?.[safeCol];
  const activeRef = `${colIndexToLetter(safeCol)}${safeRow + 1}`;

  const stats = useMemo(() => {
    let formulaCount = 0;
    let errorCount = 0;
    for (const row of evaluated) {
      for (const cell of row) {
        if (cell.isFormula) formulaCount += 1;
        if (cell.error) errorCount += 1;
      }
    }
    return { formulaCount, errorCount };
  }, [evaluated]);

  const updateCell = (
    rowIdx: number,
    colIdx: number,
    patch: Partial<SpreadsheetCell>
  ) => {
    const nextRows = spreadsheet.rows.map((row, r) =>
      r === rowIdx
        ? row.map((cell, c) => (c === colIdx ? { ...cell, ...patch } : cell))
        : row
    );
    onChange({ ...spreadsheet, rows: nextRows });
  };

  const addRow = () => {
    if (spreadsheet.rows.length >= 100) {
      onNotifyError("Maximum 100 rows supported per sheet.");
      return;
    }
    const blankRow: SpreadsheetCell[] = spreadsheet.columns.map(() => ({
      raw: "",
      align: "left",
      format: "text",
    }));
    onChange({ ...spreadsheet, rows: [...spreadsheet.rows, blankRow] });
    setSelected({ row: spreadsheet.rows.length, col: 0 });
  };

  const deleteRow = () => {
    if (spreadsheet.rows.length <= 1) {
      onNotifyError("Sheet must contain at least one row.");
      return;
    }
    const nextRows = spreadsheet.rows.filter((_, idx) => idx !== safeRow);
    onChange({ ...spreadsheet, rows: nextRows });
    setSelected({ row: Math.max(0, safeRow - 1), col: safeCol });
  };

  const addColumn = () => {
    if (spreadsheet.columns.length >= 26) {
      onNotifyError("Maximum 26 columns (A through Z) supported.");
      return;
    }
    const nextLabel = `Column ${colIndexToLetter(spreadsheet.columns.length)}`;
    const nextColumns = [...spreadsheet.columns, nextLabel];
    const nextRows = spreadsheet.rows.map((row) => [
      ...row,
      { raw: "", align: "left" as const, format: "text" as const },
    ]);
    onChange({ ...spreadsheet, columns: nextColumns, rows: nextRows });
  };

  const insertSumFormula = () => {
    const colLetter = colIndexToLetter(safeCol);
    const endRow = Math.max(1, safeRow);
    updateCell(safeRow, safeCol, {
      raw: `=SUM(${colLetter}1:${colLetter}${endRow})`,
      bold: true,
      align: "right",
      format: "currency",
    });
  };

  const handleImportCsv = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        onNotifyError("CSV file needs a header row and at least one data row.");
        return;
      }
      const parseLine = (line: string) =>
        line.split(",").map((part) => part.replace(/^"|"$/g, "").trim());
      const columns = parseLine(lines[0]!).slice(0, 26);
      const rows: SpreadsheetCell[][] = lines.slice(1, 101).map((line) => {
        const vals = parseLine(line);
        return columns.map((_, idx) => {
          const val = vals[idx] ?? "";
          const isNumeric = val !== "" && !Number.isNaN(Number(val));
          return {
            raw: val,
            align: isNumeric ? "right" : "left",
            format: isNumeric ? "number" : "text",
          };
        });
      });
      onChange({
        title: file.name.replace(/\.csv$/i, "") || spreadsheet.title,
        columns,
        rows,
      });
      setSelected({ row: 0, col: 0 });
    } catch {
      onNotifyError("Could not parse CSV file.");
    }
  };

  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected({ row: Math.min(spreadsheet.rows.length - 1, r + 1), col: c });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected({ row: Math.max(0, r - 1), col: c });
    } else if (e.key === "Enter") {
      e.preventDefault();
      setSelected({ row: Math.min(spreadsheet.rows.length - 1, r + 1), col: c });
    } else if (e.key === "Tab") {
      e.preventDefault();
      const nextCol = e.shiftKey ? Math.max(0, c - 1) : Math.min(spreadsheet.columns.length - 1, c + 1);
      setSelected({ row: r, col: nextCol });
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Spreadsheet Toolbar + Formula Bar */}
      <div className="rounded-lg border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2.5">
          <div className="flex items-center gap-1 pr-2 sm:border-r sm:border-border">
            <button
              type="button"
              title="Toggle Bold Cell"
              aria-label="Toggle Bold Cell"
              aria-pressed={Boolean(activeCell.bold)}
              onClick={() => updateCell(safeRow, safeCol, { bold: !activeCell.bold })}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md transition-colors duration-150 ${
                activeCell.bold
                  ? "bg-accent-soft text-accent"
                  : "text-ink-secondary hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <IconBold size={16} stroke={1.5} />
            </button>

            {(["left", "center", "right"] as CellAlign[]).map((align) => {
              const Icon =
                align === "left"
                  ? IconAlignLeft
                  : align === "center"
                    ? IconAlignCenter
                    : IconAlignRight;
              return (
                <button
                  key={align}
                  type="button"
                  title={`Align ${align}`}
                  aria-label={`Align ${align}`}
                  aria-pressed={activeCell.align === align}
                  onClick={() => updateCell(safeRow, safeCol, { align })}
                  className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md transition-colors duration-150 ${
                    activeCell.align === align
                      ? "bg-accent-soft text-accent"
                      : "text-ink-secondary hover:bg-surface-subtle hover:text-ink"
                  }`}
                >
                  <Icon size={16} stroke={1.5} />
                </button>
              );
            })}
          </div>

          <select
            aria-label="Cell number format"
            value={activeCell.format ?? "text"}
            onChange={(e) =>
              updateCell(safeRow, safeCol, { format: e.target.value as CellFormat })
            }
            className="min-h-[40px] rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink"
          >
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="currency">Currency ($)</option>
            <option value="percent">Percent (%)</option>
          </select>

          <button
            type="button"
            onClick={insertSumFormula}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
          >
            <IconFunction size={16} stroke={1.5} />
            <span>Insert SUM</span>
          </button>

          <button
            type="button"
            onClick={addRow}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
          >
            <IconRowInsertBottom size={16} stroke={1.5} />
            <span>Add Row</span>
          </button>

          <button
            type="button"
            onClick={addColumn}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
          >
            <IconColumnInsertRight size={16} stroke={1.5} />
            <span>Add Column</span>
          </button>

          <button
            type="button"
            onClick={deleteRow}
            aria-label="Delete selected row"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-danger-soft hover:text-danger"
          >
            <IconTrash size={16} stroke={1.5} />
          </button>

          <div className="ml-auto flex items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                void handleImportCsv(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
            >
              <IconFileImport size={16} stroke={1.5} />
              <span>Import CSV</span>
            </button>
          </div>
        </div>

        {/* Formula Input Bar */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-[40px] min-w-[56px] items-center justify-center rounded-md border border-border bg-surface-subtle px-2.5 font-mono text-xs font-semibold text-accent">
            {activeRef}
          </div>
          <input
            type="text"
            aria-label="Formula input for active cell"
            value={activeCell.raw}
            onChange={(e) => updateCell(safeRow, safeCol, { raw: e.target.value })}
            placeholder="Enter value or formula, e.g. =SUM(E1:E6) or =IF(E1>500, &quot;Review&quot;, &quot;OK&quot;)"
            className="min-h-[40px] flex-1 rounded-md border border-border bg-canvas px-3 font-mono text-xs text-ink placeholder:text-ink-muted"
          />
          <div className="inline-flex min-h-[40px] items-center rounded-md border border-border bg-surface px-3 font-mono text-xs">
            <span className="mr-2 text-ink-muted">Result:</span>
            <span className={activeEval?.error ? "font-semibold text-danger" : "font-semibold text-ink"}>
              {activeEval?.formatted ?? ""}
            </span>
          </div>
        </div>
      </div>

      {/* Spreadsheet Grid Sheet */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sheet">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="bg-surface-subtle">
                <th className="w-12 border-b border-r border-border px-2 py-2 text-center font-mono text-xs font-medium text-ink-muted">
                  #
                </th>
                {spreadsheet.columns.map((colTitle, cIdx) => (
                  <th
                    key={`${colTitle}-${cIdx}`}
                    className="border-b border-r border-border px-2 py-2 text-left last:border-r-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-accent">
                        {colIndexToLetter(cIdx)}
                      </span>
                      <input
                        type="text"
                        aria-label={`Column ${colIndexToLetter(cIdx)} header`}
                        value={colTitle}
                        onChange={(e) => {
                          const nextCols = [...spreadsheet.columns];
                          nextCols[cIdx] = e.target.value;
                          onChange({ ...spreadsheet, columns: nextCols });
                        }}
                        className="w-full bg-transparent text-xs font-semibold text-ink outline-none"
                      />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spreadsheet.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-canvas/50">
                  <td className="border-b border-r border-border bg-surface-subtle/50 px-2 py-1.5 text-center font-mono text-xs text-ink-muted">
                    {rIdx + 1}
                  </td>
                  {row.map((cell, cIdx) => {
                    const isSelected = rIdx === safeRow && cIdx === safeCol;
                    const evalCell = evaluated[rIdx]?.[cIdx];
                    const alignClass =
                      cell.align === "right"
                        ? "text-right"
                        : cell.align === "center"
                          ? "text-center"
                          : "text-left";
                    return (
                      <td
                        key={`${rIdx}-${cIdx}`}
                        onClick={() => setSelected({ row: rIdx, col: cIdx })}
                        className={`border-b border-r border-border p-0 last:border-r-0 ${
                          isSelected ? "bg-accent-soft/70 ring-1 ring-inset ring-accent" : ""
                        }`}
                      >
                        <input
                          type="text"
                          aria-label={`Cell ${colIndexToLetter(cIdx)}${rIdx + 1}`}
                          value={isSelected ? cell.raw : (evalCell?.formatted ?? cell.raw)}
                          onFocus={() => setSelected({ row: rIdx, col: cIdx })}
                          onChange={(e) => updateCell(rIdx, cIdx, { raw: e.target.value })}
                          onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                          className={`min-h-[40px] w-full bg-transparent px-2.5 text-xs outline-none ${alignClass} ${
                            cell.bold ? "font-semibold" : "font-normal"
                          } ${
                            evalCell?.error
                              ? "font-mono text-danger"
                              : cell.raw.startsWith("=") || cell.format === "currency" || cell.format === "number" || cell.format === "percent"
                                ? "font-mono text-ink"
                                : "text-ink"
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Sheet Footer */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/60 px-4 py-2 font-mono text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {spreadsheet.rows.length} rows x {spreadsheet.columns.length} cols
            </span>
            <span>{stats.formulaCount} formulas</span>
            {stats.errorCount > 0 ? (
              <span className="font-semibold text-danger">
                {stats.errorCount} formula error{stats.errorCount > 1 ? "s" : ""}
              </span>
            ) : (
              <span className="text-success">All formulas valid</span>
            )}
          </div>
          <button
            type="button"
            onClick={onResetPreset}
            className="inline-flex items-center gap-1 font-sans text-xs font-medium text-accent hover:underline"
          >
            <IconRefresh size={14} stroke={1.5} />
            <span>Reset Cost Ledger Preset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
