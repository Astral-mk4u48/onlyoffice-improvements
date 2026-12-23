import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  computeDocumentMetrics,
  computeLineDiff,
  htmlToMarkdown,
  sanitizeDocumentHtml,
} from "@/lib/document-utils";
import {
  exportDocumentToDocx,
  exportDocumentToPdf,
  exportPresentationToPdf,
  exportSpreadsheetToCsv,
  exportSpreadsheetToPdf,
} from "@/lib/exporters";
import {
  DOCUMENT_PRESET,
  PRESENTATION_PRESET,
  SPREADSHEET_PRESET,
} from "@/lib/presets";

describe("document utilities and exporters", () => {
  it("sanitizes unsafe scripts and attributes while preserving formatting", () => {
    const dirty =
      '<h1>Title</h1><script>alert(1)</script><p onclick="evil()" style="text-align:center">Hello <strong>world</strong></p>';
    const clean = sanitizeDocumentHtml(dirty);
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("onclick");
    expect(clean).toContain('style="text-align:center"');
    expect(clean).toContain("<strong>world</strong>");
  });

  it("converts HTML document to Markdown and computes metrics and line diffs", () => {
    const md = htmlToMarkdown(DOCUMENT_PRESET.html);
    expect(md).toContain("# PostgreSQL 16 Migration Runbook");
    expect(md).toContain("## 1. Pre-Cutover Verification");
    expect(md).toContain("| Signal | Warning Limit | Abort Trigger | Owner |");

    const metrics = computeDocumentMetrics(DOCUMENT_PRESET.html);
    expect(metrics.words).toBeGreaterThan(80);
    expect(metrics.headings.length).toBeGreaterThanOrEqual(4);

    const diff = computeLineDiff("Line A\nLine B", "Line A\nLine C");
    expect(diff.some((d) => d.type === "removed" && d.text === "Line B")).toBe(true);
    expect(diff.some((d) => d.type === "added" && d.text === "Line C")).toBe(true);
  });

  it("exports valid PDF binaries for document, spreadsheet, and presentation presets", async () => {
    const docPdf = await exportDocumentToPdf(DOCUMENT_PRESET);
    const sheetPdf = await exportSpreadsheetToPdf(SPREADSHEET_PRESET);
    const deckPdf = await exportPresentationToPdf(PRESENTATION_PRESET, true);

    const header = (bytes: Uint8Array) =>
      new TextDecoder().decode(bytes.slice(0, 5));

    expect(header(docPdf)).toBe("%PDF-");
    expect(docPdf.byteLength).toBeGreaterThan(1500);

    expect(header(sheetPdf)).toBe("%PDF-");
    expect(sheetPdf.byteLength).toBeGreaterThan(1200);

    expect(header(deckPdf)).toBe("%PDF-");
    expect(deckPdf.byteLength).toBeGreaterThan(1800);
  });

  it("exports a valid OOXML docx zip archive and evaluated CSV", async () => {
    const docxBytes = await exportDocumentToDocx(DOCUMENT_PRESET);
    const zip = await JSZip.loadAsync(docxBytes);
    const wordDoc = await zip.file("word/document.xml")?.async("string");
    expect(wordDoc).toBeDefined();
    expect(wordDoc).toContain("PostgreSQL 16 Migration Runbook");
    expect(zip.file("[Content_Types].xml")).toBeTruthy();

    const csv = exportSpreadsheetToCsv(SPREADSHEET_PRESET);
    expect(csv).toContain("Service,Region,Units,Unit Cost,Monthly,Status");
    expect(csv).toContain("$2,777.60");
    expect(csv).toContain("$6,769.60");
  });
});
