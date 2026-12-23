import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { escapeHtml, htmlToMarkdown, parseHtmlToBlocks } from "./document-utils";
import { evaluateSpreadsheet } from "./formula-engine";
import type {
  DocumentPayload,
  ExportRequest,
  PresentationPayload,
  SpreadsheetPayload,
} from "./schemas";

export interface ExportArtifact {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  byteLength: number;
}

const ACCENT_RGB = rgb(15 / 255, 76 / 255, 129 / 255); // #0F4C81
const INK_RGB = rgb(17 / 255, 24 / 255, 39 / 255); // #111827
const MUTED_RGB = rgb(75 / 255, 85 / 255, 99 / 255); // #4B5563
const BORDER_RGB = rgb(226 / 255, 230 / 255, 234 / 255); // #E2E6EA
const SUBTLE_RGB = rgb(244 / 255, 246 / 248, 248 / 255);

// WinAnsi safe text sanitizer so pdf-lib standard fonts never fail on user paste.
function toWinAnsi(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, "?");
}

export function sanitizeFilename(title: string, ext: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug || "document"}.${ext}`;
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const clean = toWinAnsi(text);
  const paragraphs = clean.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const next = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i]!;
      }
    }
    lines.push(current);
  }
  return lines;
}

export async function exportDocumentToPdf(doc: DocumentPayload): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsi(doc.title));
  pdf.setAuthor(toWinAnsi(doc.author));
  pdf.setCreator("OnlyOffice Enhancements");

  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);

  const pageWidth = doc.pageSize === "Letter" ? 612 : 595.28;
  const pageHeight = doc.pageSize === "Letter" ? 792 : 841.89;
  const margin = doc.margins === "narrow" ? 40 : doc.margins === "wide" ? 72 : 54;
  const contentWidth = pageWidth - margin * 2;
  const baseFontSize = doc.fontSize;

  const pages: PDFPage[] = [];
  let page = pdf.addPage([pageWidth, pageHeight]);
  pages.push(page);
  let cursorY = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < margin + 24) {
      page = pdf.addPage([pageWidth, pageHeight]);
      pages.push(page);
      cursorY = pageHeight - margin;
    }
  };

  // Document top rule and title metadata strip
  page.drawRectangle({
    x: margin,
    y: cursorY + 6,
    width: contentWidth,
    height: 2,
    color: ACCENT_RGB,
  });
  cursorY -= 12;

  const blocks = parseHtmlToBlocks(doc.html);
  let olCounter = 0;

  for (const block of blocks) {
    if (block.type !== "ol-li") olCounter = 0;

    if (block.type === "h1") {
      const size = baseFontSize + 9;
      const lines = wrapText(block.text, sansBold, size, contentWidth);
      ensureSpace(lines.length * (size + 5) + 12);
      for (const line of lines) {
        page.drawText(line, { x: margin, y: cursorY, size, font: sansBold, color: INK_RGB });
        cursorY -= size + 5;
      }
      cursorY -= 6;
    } else if (block.type === "h2") {
      const size = baseFontSize + 4;
      const lines = wrapText(block.text, sansBold, size, contentWidth);
      ensureSpace(lines.length * (size + 4) + 14);
      cursorY -= 8;
      for (const line of lines) {
        page.drawText(line, { x: margin, y: cursorY, size, font: sansBold, color: ACCENT_RGB });
        cursorY -= size + 4;
      }
      cursorY -= 4;
    } else if (block.type === "h3") {
      const size = baseFontSize + 2;
      const lines = wrapText(block.text, sansBold, size, contentWidth);
      ensureSpace(lines.length * (size + 4) + 10);
      cursorY -= 6;
      for (const line of lines) {
        page.drawText(line, { x: margin, y: cursorY, size, font: sansBold, color: INK_RGB });
        cursorY -= size + 4;
      }
      cursorY -= 2;
    } else if (block.type === "li" || block.type === "ol-li") {
      olCounter += 1;
      const prefix = block.type === "ol-li" ? `${olCounter}.` : "-";
      const indent = 16;
      const lines = wrapText(block.text, sans, baseFontSize, contentWidth - indent);
      ensureSpace(lines.length * (baseFontSize + 5) + 4);
      page.drawText(prefix, {
        x: margin + 4,
        y: cursorY,
        size: baseFontSize,
        font: sansBold,
        color: ACCENT_RGB,
      });
      for (const line of lines) {
        page.drawText(line, {
          x: margin + indent,
          y: cursorY,
          size: baseFontSize,
          font: sans,
          color: INK_RGB,
        });
        cursorY -= baseFontSize + 5;
      }
      cursorY -= 2;
    } else if (block.type === "blockquote") {
      const lines = wrapText(block.text, sans, baseFontSize, contentWidth - 18);
      const blockHeight = lines.length * (baseFontSize + 5) + 8;
      ensureSpace(blockHeight + 8);
      page.drawRectangle({
        x: margin,
        y: cursorY - blockHeight + baseFontSize + 2,
        width: 2.5,
        height: blockHeight,
        color: ACCENT_RGB,
      });
      for (const line of lines) {
        page.drawText(line, {
          x: margin + 12,
          y: cursorY,
          size: baseFontSize,
          font: sans,
          color: MUTED_RGB,
        });
        cursorY -= baseFontSize + 5;
      }
      cursorY -= 8;
    } else if (block.type === "code") {
      const codeSize = Math.max(8.5, baseFontSize - 1.5);
      const rawLines = toWinAnsi(block.text).split("\n");
      const wrapped: string[] = [];
      for (const rawLine of rawLines) {
        if (mono.widthOfTextAtSize(rawLine, codeSize) <= contentWidth - 20) {
          wrapped.push(rawLine);
        } else {
          wrapped.push(...wrapText(rawLine, mono, codeSize, contentWidth - 20));
        }
      }
      const boxHeight = wrapped.length * (codeSize + 4) + 14;
      ensureSpace(boxHeight + 10);
      page.drawRectangle({
        x: margin,
        y: cursorY - boxHeight + codeSize + 4,
        width: contentWidth,
        height: boxHeight,
        color: SUBTLE_RGB,
        borderColor: BORDER_RGB,
        borderWidth: 0.75,
      });
      cursorY -= 4;
      for (const line of wrapped) {
        page.drawText(line, {
          x: margin + 10,
          y: cursorY,
          size: codeSize,
          font: mono,
          color: INK_RGB,
        });
        cursorY -= codeSize + 4;
      }
      cursorY -= 12;
    } else if (block.type === "table" && block.rows && block.rows.length > 0) {
      const colCount = Math.max(...block.rows.map((r) => r.length));
      const colWidth = contentWidth / Math.max(1, colCount);
      const rowHeight = baseFontSize + 12;

      for (let rIdx = 0; rIdx < block.rows.length; rIdx += 1) {
        ensureSpace(rowHeight + 4);
        const row = block.rows[rIdx]!;
        const isHeader = rIdx === 0;
        const rowBottom = cursorY - rowHeight + baseFontSize;

        if (isHeader) {
          page.drawRectangle({
            x: margin,
            y: rowBottom,
            width: contentWidth,
            height: rowHeight,
            color: SUBTLE_RGB,
          });
        }

        page.drawRectangle({
          x: margin,
          y: rowBottom,
          width: contentWidth,
          height: rowHeight,
          borderColor: BORDER_RGB,
          borderWidth: 0.75,
        });

        for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
          const cellText = toWinAnsi(row[cIdx] ?? "");
          const font = isHeader ? sansBold : sans;
          const truncated =
            font.widthOfTextAtSize(cellText, baseFontSize - 1) > colWidth - 10
              ? `${cellText.slice(0, Math.max(4, Math.floor((colWidth - 16) / 5.5)))}...`
              : cellText;
          page.drawText(truncated, {
            x: margin + cIdx * colWidth + 6,
            y: rowBottom + 7,
            size: baseFontSize - 1,
            font,
            color: INK_RGB,
          });
        }
        cursorY -= rowHeight;
      }
      cursorY -= 10;
    } else {
      const lines = wrapText(block.text, sans, baseFontSize, contentWidth);
      ensureSpace(lines.length * (baseFontSize + 5) + 6);
      for (const line of lines) {
        page.drawText(line, {
          x: margin,
          y: cursorY,
          size: baseFontSize,
          font: sans,
          color: INK_RGB,
        });
        cursorY -= baseFontSize + 5;
      }
      cursorY -= 6;
    }
  }

  // Page footers with total page count
  pages.forEach((p, idx) => {
    const footer = `${toWinAnsi(doc.title)}  |  Page ${idx + 1} of ${pages.length}`;
    p.drawLine({
      start: { x: margin, y: margin - 8 },
      end: { x: pageWidth - margin, y: margin - 8 },
      thickness: 0.5,
      color: BORDER_RGB,
    });
    p.drawText(footer, {
      x: margin,
      y: margin - 20,
      size: 8.5,
      font: sans,
      color: MUTED_RGB,
    });
  });

  return pdf.save();
}

export async function exportSpreadsheetToPdf(sheet: SpreadsheetPayload): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsi(sheet.title));
  pdf.setCreator("OnlyOffice Enhancements");

  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const evaluated = evaluateSpreadsheet(sheet.rows);

  const page = pdf.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - margin;

  page.drawText(toWinAnsi(sheet.title), {
    x: margin,
    y: cursorY,
    size: 16,
    font: sansBold,
    color: INK_RGB,
  });
  cursorY -= 16;

  const formulaCount = sheet.rows
    .flat()
    .filter((c) => c.raw.trim().startsWith("=")).length;
  page.drawText(
    `Spreadsheet Export  |  ${sheet.rows.length} rows x ${sheet.columns.length} columns  |  ${formulaCount} active formulas`,
    {
      x: margin,
      y: cursorY,
      size: 9,
      font: sans,
      color: MUTED_RGB,
    }
  );
  cursorY -= 20;

  const colCount = Math.max(1, sheet.columns.length);
  const firstColWidth = colCount > 2 ? contentWidth * 0.28 : contentWidth / colCount;
  const otherColWidth =
    colCount > 2 ? (contentWidth - firstColWidth) / (colCount - 1) : contentWidth / colCount;

  const colX = (idx: number) =>
    idx === 0 ? margin : margin + firstColWidth + (idx - 1) * otherColWidth;
  const colW = (idx: number) => (idx === 0 ? firstColWidth : otherColWidth);

  const rowHeight = 24;

  // Header row
  page.drawRectangle({
    x: margin,
    y: cursorY - rowHeight,
    width: contentWidth,
    height: rowHeight,
    color: ACCENT_RGB,
  });
  sheet.columns.forEach((colName, cIdx) => {
    page.drawText(toWinAnsi(colName), {
      x: colX(cIdx) + 8,
      y: cursorY - rowHeight + 8,
      size: 9.5,
      font: sansBold,
      color: rgb(1, 1, 1),
    });
  });
  cursorY -= rowHeight;

  // Data rows
  for (let rIdx = 0; rIdx < evaluated.length; rIdx += 1) {
    if (cursorY - rowHeight < margin + 16) break;
    const evalRow = evaluated[rIdx]!;
    const rawRow = sheet.rows[rIdx]!;

    if (rIdx % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: cursorY - rowHeight,
        width: contentWidth,
        height: rowHeight,
        color: SUBTLE_RGB,
      });
    }

    page.drawRectangle({
      x: margin,
      y: cursorY - rowHeight,
      width: contentWidth,
      height: rowHeight,
      borderColor: BORDER_RGB,
      borderWidth: 0.6,
    });

    for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
      const cell = evalRow[cIdx];
      const meta = rawRow[cIdx];
      if (!cell) continue;
      const font = meta?.bold ? sansBold : sans;
      const text = toWinAnsi(cell.formatted);
      const width = colW(cIdx);
      const textWidth = font.widthOfTextAtSize(text, 9.5);
      let x = colX(cIdx) + 8;
      if (meta?.align === "right") {
        x = colX(cIdx) + width - textWidth - 8;
      } else if (meta?.align === "center") {
        x = colX(cIdx) + (width - textWidth) / 2;
      }

      page.drawText(text, {
        x: Math.max(colX(cIdx) + 4, x),
        y: cursorY - rowHeight + 8,
        size: 9.5,
        font,
        color: cell.error ? rgb(185 / 255, 28 / 255, 28 / 255) : INK_RGB,
      });
    }
    cursorY -= rowHeight;
  }

  return pdf.save();
}

export async function exportPresentationToPdf(
  deck: PresentationPayload,
  includeSpeakerNotes = true
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsi(deck.title));
  pdf.setCreator("OnlyOffice Enhancements");

  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // 16:9 widescreen slide dimensions
  const pageWidth = 792;
  const pageHeight = 445.5;
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  deck.slides.forEach((slide, idx) => {
    const page = pdf.addPage([pageWidth, pageHeight]);

    // Top blueprint hairline bar
    page.drawRectangle({
      x: 0,
      y: pageHeight - 6,
      width: pageWidth,
      height: 6,
      color: ACCENT_RGB,
    });

    if (slide.layout === "title") {
      const titleLines = wrapText(slide.title, sansBold, 28, contentWidth);
      let y = pageHeight - 150;
      for (const line of titleLines) {
        page.drawText(line, { x: margin, y, size: 28, font: sansBold, color: INK_RGB });
        y -= 36;
      }
      y -= 8;
      const subLines = wrapText(slide.subtitle, sans, 14, contentWidth * 0.85);
      for (const line of subLines) {
        page.drawText(line, { x: margin, y, size: 14, font: sans, color: MUTED_RGB });
        y -= 20;
      }
      if (slide.body.trim()) {
        page.drawText(toWinAnsi(slide.body), {
          x: margin,
          y: 88,
          size: 11,
          font: sansBold,
          color: ACCENT_RGB,
        });
      }
    } else if (slide.layout === "two-column") {
      page.drawText(toWinAnsi(slide.title), {
        x: margin,
        y: pageHeight - 54,
        size: 20,
        font: sansBold,
        color: INK_RGB,
      });
      page.drawText(toWinAnsi(slide.subtitle), {
        x: margin,
        y: pageHeight - 76,
        size: 11,
        font: sans,
        color: MUTED_RGB,
      });

      const colW = (contentWidth - 28) / 2;
      const drawCol = (text: string, startX: number) => {
        let y = pageHeight - 116;
        for (const rawLine of toWinAnsi(text).split("\n")) {
          const wrapped = wrapText(rawLine, sans, 11.5, colW - 12);
          for (const line of wrapped) {
            if (y < 76) break;
            page.drawText(line, { x: startX, y, size: 11.5, font: sans, color: INK_RGB });
            y -= 18;
          }
        }
      };

      drawCol(slide.body, margin);
      page.drawLine({
        start: { x: margin + colW + 14, y: pageHeight - 104 },
        end: { x: margin + colW + 14, y: 84 },
        thickness: 0.75,
        color: BORDER_RGB,
      });
      drawCol(slide.secondaryBody, margin + colW + 28);
    } else if (slide.layout === "metric") {
      page.drawText(toWinAnsi(slide.title), {
        x: margin,
        y: pageHeight - 54,
        size: 20,
        font: sansBold,
        color: INK_RGB,
      });
      page.drawText(toWinAnsi(slide.subtitle), {
        x: margin,
        y: pageHeight - 76,
        size: 11,
        font: sans,
        color: MUTED_RGB,
      });

      const [metricPart, captionPart] = toWinAnsi(slide.body).split("|");
      page.drawText((metricPart ?? "").trim(), {
        x: margin,
        y: pageHeight - 160,
        size: 42,
        font: sansBold,
        color: ACCENT_RGB,
      });
      if (captionPart) {
        page.drawText(captionPart.trim(), {
          x: margin,
          y: pageHeight - 188,
          size: 12,
          font: sans,
          color: MUTED_RGB,
        });
      }

      let y = pageHeight - 230;
      for (const line of toWinAnsi(slide.secondaryBody).split("\n").filter(Boolean)) {
        page.drawText(`- ${line}`, { x: margin, y, size: 12, font: sans, color: INK_RGB });
        y -= 20;
      }
    } else {
      page.drawText(toWinAnsi(slide.title), {
        x: margin,
        y: pageHeight - 54,
        size: 20,
        font: sansBold,
        color: INK_RGB,
      });
      page.drawText(toWinAnsi(slide.subtitle), {
        x: margin,
        y: pageHeight - 76,
        size: 11,
        font: sans,
        color: MUTED_RGB,
      });

      let y = pageHeight - 114;
      for (const rawLine of toWinAnsi(slide.body).split("\n")) {
        const wrapped = wrapText(rawLine, sans, 12.5, contentWidth);
        for (const line of wrapped) {
          if (y < 78) break;
          page.drawText(line, { x: margin, y, size: 12.5, font: sans, color: INK_RGB });
          y -= 20;
        }
        y -= 4;
      }
    }

    // Optional speaker notes footer band
    if (includeSpeakerNotes && slide.notes.trim()) {
      page.drawRectangle({
        x: margin,
        y: 34,
        width: contentWidth,
        height: 28,
        color: SUBTLE_RGB,
        borderColor: BORDER_RGB,
        borderWidth: 0.5,
      });
      const noteLine = wrapText(`Notes: ${slide.notes}`, sans, 8.5, contentWidth - 16)[0] ?? "";
      page.drawText(noteLine, {
        x: margin + 8,
        y: 44,
        size: 8.5,
        font: sans,
        color: MUTED_RGB,
      });
    }

    page.drawText(`${toWinAnsi(deck.title)}  |  Slide ${idx + 1} / ${deck.slides.length}`, {
      x: margin,
      y: 14,
      size: 8.5,
      font: sans,
      color: MUTED_RGB,
    });
  });

  return pdf.save();
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// Generates a valid OOXML .docx archive compatible with OnlyOffice, LibreOffice, and Word.
export async function exportDocumentToDocx(doc: DocumentPayload): Promise<Uint8Array> {
  const zip = new JSZip();
  const blocks = parseHtmlToBlocks(doc.html);

  const paragraphsXml: string[] = [];
  for (const block of blocks) {
    if (block.type === "table" && block.rows) {
      const rowsXml = block.rows
        .map((row) => {
          const cellsXml = row
            .map(
              (cell) =>
                `<w:tc><w:p><w:r><w:t xml:space="preserve">${escapeXml(cell)}</w:t></w:r></w:p></w:tc>`
            )
            .join("");
          return `<w:tr>${cellsXml}</w:tr>`;
        })
        .join("");
      paragraphsXml.push(`<w:tbl>${rowsXml}</w:tbl>`);
      continue;
    }

    const sz =
      block.type === "h1" ? 36 : block.type === "h2" ? 28 : block.type === "h3" ? 24 : doc.fontSize * 2;
    const isBold = block.type === "h1" || block.type === "h2" || block.type === "h3";
    const prefix = block.type === "li" ? "- " : "";
    const rPr = `<w:rPr>${isBold ? "<w:b/>" : ""}<w:sz w:val="${sz}"/></w:rPr>`;
    paragraphsXml.push(
      `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(prefix + block.text)}</w:t></w:r></w:p>`
    );
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml.join("\n    ")}
    <w:sectPr/>
  </w:body>
</w:document>`;

  zip.file("[Content_Types].xml", contentTypesXml);
  zip.folder("_rels")?.file(".rels", relsXml);
  zip.folder("word")?.file("document.xml", documentXml);

  return zip.generateAsync({ type: "uint8array" });
}

export function exportSpreadsheetToCsv(sheet: SpreadsheetPayload): string {
  const evaluated = evaluateSpreadsheet(sheet.rows);
  const escapeCsv = (val: string) => {
    if (/[",\n]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const headerLine = sheet.columns.map(escapeCsv).join(",");
  const dataLines = evaluated.map((row) =>
    row.map((cell) => escapeCsv(cell.formatted)).join(",")
  );
  return [headerLine, ...dataLines].join("\n");
}

export async function generateExportArtifact(req: ExportRequest): Promise<ExportArtifact> {
  const encoder = new TextEncoder();

  if (req.mode === "document") {
    if (!req.document) throw new Error("Document payload is required for document export.");
    const doc = req.document;

    if (req.format === "pdf") {
      const bytes = await exportDocumentToPdf(doc);
      return {
        bytes,
        contentType: "application/pdf",
        filename: sanitizeFilename(doc.title, "pdf"),
        byteLength: bytes.byteLength,
      };
    }
    if (req.format === "docx") {
      const bytes = await exportDocumentToDocx(doc);
      return {
        bytes,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename: sanitizeFilename(doc.title, "docx"),
        byteLength: bytes.byteLength,
      };
    }
    if (req.format === "markdown") {
      const md = htmlToMarkdown(doc.html);
      const bytes = encoder.encode(md);
      return {
        bytes,
        contentType: "text/markdown; charset=utf-8",
        filename: sanitizeFilename(doc.title, "md"),
        byteLength: bytes.byteLength,
      };
    }
    if (req.format === "html") {
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title><style>body{font-family:sans-serif;max-width:740px;margin:40px auto;padding:0 20px;color:#111827;line-height:1.6}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}pre{background:#f3f4f6;padding:12px;border-radius:6px;overflow:auto}</style></head><body>${doc.html}</body></html>`;
      const bytes = encoder.encode(html);
      return {
        bytes,
        contentType: "text/html; charset=utf-8",
        filename: sanitizeFilename(doc.title, "html"),
        byteLength: bytes.byteLength,
      };
    }
    const bytes = encoder.encode(JSON.stringify(doc, null, 2));
    return {
      bytes,
      contentType: "application/json; charset=utf-8",
      filename: sanitizeFilename(doc.title, "json"),
      byteLength: bytes.byteLength,
    };
  }

  if (req.mode === "spreadsheet") {
    if (!req.spreadsheet) {
      throw new Error("Spreadsheet payload is required for spreadsheet export.");
    }
    const sheet = req.spreadsheet;

    if (req.format === "pdf") {
      const bytes = await exportSpreadsheetToPdf(sheet);
      return {
        bytes,
        contentType: "application/pdf",
        filename: sanitizeFilename(sheet.title, "pdf"),
        byteLength: bytes.byteLength,
      };
    }
    if (req.format === "csv") {
      const bytes = encoder.encode(exportSpreadsheetToCsv(sheet));
      return {
        bytes,
        contentType: "text/csv; charset=utf-8",
        filename: sanitizeFilename(sheet.title, "csv"),
        byteLength: bytes.byteLength,
      };
    }
    if (req.format === "markdown") {
      const evaluated = evaluateSpreadsheet(sheet.rows);
      const md = [
        `# ${sheet.title}`,
        "",
        `| ${sheet.columns.join(" | ")} |`,
        `| ${sheet.columns.map(() => "---").join(" | ")} |`,
        ...evaluated.map((r) => `| ${r.map((c) => c.formatted).join(" | ")} |`),
      ].join("\n");
      const bytes = encoder.encode(md);
      return {
        bytes,
        contentType: "text/markdown; charset=utf-8",
        filename: sanitizeFilename(sheet.title, "md"),
        byteLength: bytes.byteLength,
      };
    }
    const bytes = encoder.encode(JSON.stringify(sheet, null, 2));
    return {
      bytes,
      contentType: "application/json; charset=utf-8",
      filename: sanitizeFilename(sheet.title, "json"),
      byteLength: bytes.byteLength,
    };
  }

  if (!req.presentation) {
    throw new Error("Presentation payload is required for presentation export.");
  }
  const deck = req.presentation;

  if (req.format === "pdf") {
    const bytes = await exportPresentationToPdf(deck, req.includeSpeakerNotes);
    return {
      bytes,
      contentType: "application/pdf",
      filename: sanitizeFilename(deck.title, "pdf"),
      byteLength: bytes.byteLength,
    };
  }
  if (req.format === "markdown") {
    const md = deck.slides
      .map(
        (s, i) =>
          `<!-- Slide ${i + 1} (${s.layout}) -->\n# ${s.title}\n\n${s.subtitle}\n\n${s.body}${s.secondaryBody ? `\n\n${s.secondaryBody}` : ""}`
      )
      .join("\n\n---\n\n");
    const bytes = encoder.encode(md);
    return {
      bytes,
      contentType: "text/markdown; charset=utf-8",
      filename: sanitizeFilename(deck.title, "md"),
      byteLength: bytes.byteLength,
    };
  }
  const bytes = encoder.encode(JSON.stringify(deck, null, 2));
  return {
    bytes,
    contentType: "application/json; charset=utf-8",
    filename: sanitizeFilename(deck.title, "json"),
    byteLength: bytes.byteLength,
  };
}
