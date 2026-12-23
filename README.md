# OnlyOffice Enhancements

A multi-format browser office workbench for editing documents, formula-driven spreadsheets, and widescreen slide decks with room-based collaboration, track-changes diffs, and validated PDF/OOXML export.

## Architecture & Features

I built this tool to address the everyday workflow gaps that push Linux and cross-platform engineers from LibreOffice toward OnlyOffice: fragmented single-format windows, desktop file-lock conflicts during team reviews, and fragile PDF/DOCX handoffs.

- **Unified Tabbed Workbench**: Switch cleanly between a rich-text Document editor (with Markdown round-trip and LCS track-changes diff), a recursive-descent Spreadsheet formula engine (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `ROUND`, `ABS`, `IF`, cycle and `#DIV/0!` detection), and a 16:9 Presentation studio with speaker notes and fullscreen keyboard playback.
- **Room-Based Collaboration**: Clicking **Collaborate** starts a versioned room via `POST /api/collab`, syncs edits instantly across same-browser tabs with `BroadcastChannel`, and synchronizes cross-device edits, participant presence, and threaded review notes via `GET/PATCH /api/collab/[roomId]`.
- **Validated Binary Exports**: `POST /api/export` validates payloads with Zod and compiles real `%PDF-1.4` binaries via `pdf-lib` (portrait A4/Letter documents, landscape spreadsheet tables, 16:9 presentation slides), native OOXML `.docx` archives via `jszip`, RFC 4180 CSV, Markdown, and standalone HTML.
- **Keyboard-First Controls**: Full shortcut coverage (`?` reference modal, `Ctrl+B/I/U`, `Ctrl+F`, `Ctrl+E` PDF export, `Ctrl+S` baseline sync, `Ctrl+Shift+C` collaboration drawer, `Alt+1/2/3` format switching).

```mermaid
flowchart LR
  Browser["Browser Workbench (Document / Spreadsheet / Slides)"]
  BC["BroadcastChannel (Instant Tab Sync)"]
  ExportAPI["POST /api/export (Zod + Rate Limit)"]
  CollabAPI["GET/POST/PATCH /api/collab (Zod + Revision Check)"]
  HealthAPI["GET /api/healthz"]
  Store["Upstash Redis REST (or Memory LRU Fallback)"]
  Engines["pdf-lib PDF + JSZip OOXML DOCX + CSV/MD"]

  Browser <--> BC
  Browser --> ExportAPI --> Engines
  Browser <--> CollabAPI <--> Store
  HealthAPI --> Store
```

## Trade-offs & Known Limitations

I chose HTTP revision-checked room sync paired with `BroadcastChannel` and an optional Upstash Redis REST backend so the app deploys cleanly to stateless Vercel serverless functions without requiring a dedicated WebSocket daemon. When `UPSTASH_REDIS_REST_URL` is omitted, rooms fall back to an in-memory LRU store scoped to the active Node process. Past roughly 500 concurrent editors or character-level operational transforms, I would swap the full-document revision snapshots for a CRDT backend (such as Yjs over a persistent WebSocket worker) and move PDF rendering of CJK/custom webfonts to an embedded font subsetting worker.

## Local Setup

```bash
git clone https://github.com/Astral-mk4u48/onlyoffice-improvements.git
cd onlyoffice-improvements
cp .env.example .env.local
npm install
npm run dev
```

Run lint, type checks, tests, and production build locally:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deployment

- Live App: https://onlyoffice-improvements.vercel.app
- Health Check: https://onlyoffice-improvements.vercel.app/api/healthz
- Export Endpoint: `POST https://onlyoffice-improvements.vercel.app/api/export`
- Collaboration Rooms: `POST https://onlyoffice-improvements.vercel.app/api/collab`

## License

MIT
