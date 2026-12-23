export interface DocumentBlock {
  type: "h1" | "h2" | "h3" | "p" | "li" | "ol-li" | "blockquote" | "code" | "table";
  text: string;
  rows?: string[][];
}

export interface DocumentMetrics {
  words: number;
  characters: number;
  readingMinutes: number;
  headings: Array<{ level: number; text: string }>;
}

export interface DiffLine {
  type: "unchanged" | "added" | "removed";
  text: string;
}

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITY_MAP[m] ?? m);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Restricts stored/rendered document HTML to safe formatting tags and text-align styles.
export function sanitizeDocumentHtml(html: string): string {
  let clean = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");

  // Keep only safe text-align inline style declarations.
  clean = clean.replace(/style\s*=\s*"([^"]*)"/gi, (_match, css: string) => {
    const alignMatch = /text-align\s*:\s*(left|center|right|justify)/i.exec(css);
    return alignMatch ? `style="text-align:${alignMatch[1]!.toLowerCase()}"` : "";
  });

  return clean.trim();
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h1|h2|h3|li|tr|blockquote|pre)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseHtmlToBlocks(html: string): DocumentBlock[] {
  const safe = sanitizeDocumentHtml(html);
  const blocks: DocumentBlock[] = [];

  const tokenRegex =
    /<(h1|h2|h3|p|blockquote|pre|ul|ol|table)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;

  let match: RegExpExecArray | null = null;
  while ((match = tokenRegex.exec(safe)) !== null) {
    const tag = match[1]!.toLowerCase();
    const inner = match[2] ?? "";

    if (tag === "ul" || tag === "ol") {
      const liRegex = /<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null = null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const text = stripHtmlTags(liMatch[1] ?? "").replace(/\s+/g, " ").trim();
        if (text) {
          blocks.push({ type: tag === "ol" ? "ol-li" : "li", text });
        }
      }
      continue;
    }

    if (tag === "table") {
      const rows: string[][] = [];
      const trRegex = /<tr(?:\s[^>]*)?>([\s\S]*?)<\/tr>/gi;
      let trMatch: RegExpExecArray | null = null;
      while ((trMatch = trRegex.exec(inner)) !== null) {
        const cells: string[] = [];
        const cellRegex = /<(?:th|td)(?:\s[^>]*)?>([\s\S]*?)<\/(?:th|td)>/gi;
        let cellMatch: RegExpExecArray | null = null;
        while ((cellMatch = cellRegex.exec(trMatch[1] ?? "")) !== null) {
          cells.push(stripHtmlTags(cellMatch[1] ?? "").replace(/\s+/g, " ").trim());
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) {
        blocks.push({ type: "table", text: "", rows });
      }
      continue;
    }

    if (tag === "pre") {
      const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, "")).trim();
      if (text) blocks.push({ type: "code", text });
      continue;
    }

    const text = stripHtmlTags(inner).replace(/\s+/g, " ").trim();
    if (!text) continue;

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "blockquote") {
      blocks.push({ type: tag, text });
    } else {
      blocks.push({ type: "p", text });
    }
  }

  if (blocks.length === 0) {
    const plain = stripHtmlTags(safe);
    for (const line of plain.split("\n")) {
      const trimmed = line.trim();
      if (trimmed) blocks.push({ type: "p", text: trimmed });
    }
  }

  return blocks;
}

export function htmlToMarkdown(html: string): string {
  const blocks = parseHtmlToBlocks(html);
  const lines: string[] = [];
  let olCounter = 0;

  for (const block of blocks) {
    if (block.type !== "ol-li") olCounter = 0;

    switch (block.type) {
      case "h1":
        lines.push(`# ${block.text}`, "");
        break;
      case "h2":
        lines.push(`## ${block.text}`, "");
        break;
      case "h3":
        lines.push(`### ${block.text}`, "");
        break;
      case "blockquote":
        lines.push(`> ${block.text}`, "");
        break;
      case "code":
        lines.push("```", block.text, "```", "");
        break;
      case "li":
        lines.push(`- ${block.text}`);
        break;
      case "ol-li":
        olCounter += 1;
        lines.push(`${olCounter}. ${block.text}`);
        break;
      case "table": {
        const rows = block.rows ?? [];
        if (rows.length > 0) {
          const header = rows[0]!;
          lines.push(`| ${header.join(" | ")} |`);
          lines.push(`| ${header.map(() => "---").join(" | ")} |`);
          for (const row of rows.slice(1)) {
            lines.push(`| ${row.join(" | ")} |`);
          }
          lines.push("");
        }
        break;
      }
      case "p":
        lines.push(block.text, "");
        break;
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;
  let inCode = false;
  let codeLines: string[] = [];

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith("```")) {
      closeList();
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    if (line.startsWith("### ")) {
      closeList();
      out.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      closeList();
      out.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith("> ")) {
      closeList();
      out.push(`<blockquote>${escapeHtml(line.slice(2))}</blockquote>`);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${escapeHtml(line.slice(2))}</li>`);
    } else {
      closeList();
      const formatted = escapeHtml(line)
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>")
        .replace(/`([^`]+)`/g, "<code>$1</code>");
      out.push(`<p>${formatted}</p>`);
    }
  }

  closeList();
  if (inCode && codeLines.length > 0) {
    out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }

  return out.join("");
}

export function computeDocumentMetrics(html: string): DocumentMetrics {
  const plain = stripHtmlTags(html);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const characters = plain.length;
  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  const blocks = parseHtmlToBlocks(html);
  const headings = blocks
    .filter((b) => b.type === "h1" || b.type === "h2" || b.type === "h3")
    .map((b) => ({
      level: Number(b.type.slice(1)),
      text: b.text,
    }));

  return { words, characters, readingMinutes, headings };
}

// Computes an LCS line diff for revision tracking between baseline and current text.
export function computeLineDiff(baselineText: string, currentText: string): DiffLine[] {
  const a = baselineText.split("\n").map((l) => l.trim()).filter(Boolean);
  const b = currentText.split("\n").map((l) => l.trim()).filter(Boolean);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i]![j] = (dp[i + 1]?.[j + 1] ?? 0) + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]?.[j] ?? 0, dp[i]?.[j + 1] ?? 0);
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ type: "unchanged", text: a[i]! });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      diff.push({ type: "removed", text: a[i]! });
      i += 1;
    } else {
      diff.push({ type: "added", text: b[j]! });
      j += 1;
    }
  }

  while (i < m) {
    diff.push({ type: "removed", text: a[i]! });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: "added", text: b[j]! });
    j += 1;
  }

  return diff;
}
