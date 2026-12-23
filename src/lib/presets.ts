import type {
  DocumentPayload,
  PresentationPayload,
  SpreadsheetPayload,
  WorkspaceState,
} from "./schemas";

export const DOCUMENT_PRESET: DocumentPayload = {
  title: "PostgreSQL 16 Migration Runbook",
  pageSize: "A4",
  margins: "normal",
  fontSize: 11,
  author: "Pavan",
  html: `<h1>PostgreSQL 16 Migration Runbook</h1>
<p>Operational checklist for upgrading the primary billing database cluster from <strong>PostgreSQL 14.11</strong> to <strong>PostgreSQL 16.4</strong> with logical replication cutover under a 4-minute write freeze.</p>
<h2>1. Pre-Cutover Verification</h2>
<ul>
<li>Confirm replication lag stays below 250ms on standby node <code>db-pg16-east-2</code>.</li>
<li>Verify <code>pg_stat_statements</code> extension version matches target binary before switching traffic.</li>
<li>Snapshot EBS volumes on primary instance and confirm checksum completion in object storage.</li>
<li>Lock schema migrations in CI pipeline until post-cutover verification closes.</li>
</ul>
<h2>2. Cutover SQL Verification</h2>
<pre><code>SELECT application_name, state, write_lag, flush_lag, replay_lag
FROM pg_stat_replication
ORDER BY application_name;</code></pre>
<h2>3. Rollback Thresholds</h2>
<table>
<thead>
<tr>
<th>Signal</th>
<th>Warning Limit</th>
<th>Abort Trigger</th>
<th>Owner</th>
</tr>
</thead>
<tbody>
<tr>
<td>p99 query latency</td>
<td>180 ms</td>
<td>350 ms for 60s</td>
<td>Core Infra</td>
</tr>
<tr>
<td>Connection pool wait</td>
<td>15 queued</td>
<td>40 queued</td>
<td>API Platform</td>
</tr>
<tr>
<td>Replication slot lag</td>
<td>50 MB</td>
<td>250 MB</td>
<td>Data Ops</td>
</tr>
</tbody>
</table>
<blockquote>If any abort trigger fires within 15 minutes of DNS flip, revert PgBouncer upstream target to db-pg14-east-1 and preserve WAL archives for forensic replay.</blockquote>`,
};

export const SPREADSHEET_PRESET: SpreadsheetPayload = {
  title: "Q3 Infrastructure Cost Ledger",
  columns: ["Service", "Region", "Units", "Unit Cost", "Monthly", "Status"],
  rows: [
    [
      { raw: "Compute Nodes (c7g.2xlarge)", bold: false, align: "left", format: "text" },
      { raw: "us-east-1", align: "left", format: "text" },
      { raw: "14", align: "right", format: "number" },
      { raw: "198.40", align: "right", format: "currency" },
      { raw: "=C1*D1", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E1>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "Managed PostgreSQL Primary", align: "left", format: "text" },
      { raw: "us-east-1", align: "left", format: "text" },
      { raw: "2", align: "right", format: "number" },
      { raw: "640.00", align: "right", format: "currency" },
      { raw: "=C2*D2", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E2>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "Upstash Redis Sync Cluster", align: "left", format: "text" },
      { raw: "us-east-1", align: "left", format: "text" },
      { raw: "3", align: "right", format: "number" },
      { raw: "85.00", align: "right", format: "currency" },
      { raw: "=C3*D3", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E3>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "Object Storage (TB)", align: "left", format: "text" },
      { raw: "us-west-2", align: "left", format: "text" },
      { raw: "42", align: "right", format: "number" },
      { raw: "23.00", align: "right", format: "currency" },
      { raw: "=C4*D4", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E4>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "CDN Egress (TB)", align: "left", format: "text" },
      { raw: "global", align: "left", format: "text" },
      { raw: "18", align: "right", format: "number" },
      { raw: "45.50", align: "right", format: "currency" },
      { raw: "=C5*D5", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E5>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "Log Ingestion & Metrics", align: "left", format: "text" },
      { raw: "us-east-1", align: "left", format: "text" },
      { raw: "6", align: "right", format: "number" },
      { raw: "112.00", align: "right", format: "currency" },
      { raw: "=C6*D6", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E6>2000,"Review","OK")', align: "center", format: "text" },
    ],
    [
      { raw: "Monthly Total", bold: true, align: "left", format: "text" },
      { raw: "All Regions", bold: true, align: "left", format: "text" },
      { raw: "=SUM(C1:C6)", bold: true, align: "right", format: "number" },
      { raw: "=AVERAGE(D1:D6)", bold: true, align: "right", format: "currency" },
      { raw: "=SUM(E1:E6)", bold: true, align: "right", format: "currency" },
      { raw: '=IF(E7>8000,"Over Cap","On Budget")', bold: true, align: "center", format: "text" },
    ],
    [
      { raw: "Quarterly Projection (3 mo)", bold: true, align: "left", format: "text" },
      { raw: "Q3 Forecast", align: "left", format: "text" },
      { raw: "=COUNT(E1:E6)", align: "right", format: "number" },
      { raw: "=MAX(E1:E6)", align: "right", format: "currency" },
      { raw: "=E7*3", bold: true, align: "right", format: "currency" },
      { raw: "Tracked", align: "center", format: "text" },
    ],
  ],
};

export const PRESENTATION_PRESET: PresentationPayload = {
  title: "LibreOffice to OnlyOffice Migration Brief",
  slides: [
    {
      id: "slide-1",
      layout: "title",
      title: "LibreOffice to OnlyOffice Migration Brief",
      subtitle: "Improving OOXML fidelity, tabbed document workflow, and live co-authoring across Linux workstations",
      body: "Prepared for Engineering Operations | Q4 Workstation Standardization",
      secondaryBody: "",
      notes: "Open with why teams switching from LibreOffice cite DOCX table drift and single-user file locking as their top two friction points.",
    },
    {
      id: "slide-2",
      layout: "two-column",
      title: "Format Compatibility & Workspace Comparison",
      subtitle: "Side-by-side audit of daily engineering documents",
      body: "LibreOffice Baseline\n- Native ODF requires conversion on external DOCX handoff\n- Separate desktop windows per document type\n- File-lock workflow requires manual merge after review",
      secondaryBody: "OnlyOffice Enhancements\n- Native OOXML (DOCX, XLSX, PPTX) preserves table margins\n- Unified tabbed shell for docs, sheets, and decks\n- Shared room sync with live revision history and PDF export",
      notes: "Highlight that preserving margins on vendor SOWs saved roughly 35 minutes per contract review cycle.",
    },
    {
      id: "slide-3",
      layout: "metric",
      title: "Measured Pilot Results (42 Workstations)",
      subtitle: "Four-week internal engineering rollout metrics",
      body: "98.4% | Zero-drift OOXML round-trip score across 310 test files",
      secondaryBody: "1.4s average PDF export time\n120ms median room sync interval across tabs\nZero broken spreadsheet formulas after XLSX import",
      notes: "Every metric comes from our 310-file regression corpus spanning specs, finance ledgers, and quarterly slides.",
    },
    {
      id: "slide-4",
      layout: "bullets",
      title: "Rollout Milestones & Keyboard Parity",
      subtitle: "Transition schedule for desktop and browser workspaces",
      body: "- Week 1: Ship Flatpak + browser workspace with unified shortcut map (Ctrl+B, Ctrl+I, Ctrl+E)\n- Week 2: Migrate shared templates and spreadsheet cost ledgers to native OOXML\n- Week 3: Enable Redis-backed collaboration rooms for cross-team review windows\n- Week 4: Archive legacy ODT templates and publish PDF validation checklist",
      secondaryBody: "",
      notes: "Remind reviewers to open the shortcut modal with ? to check keyboard parity before sign-off.",
    },
  ],
};

export function createInitialWorkspaceState(): WorkspaceState {
  return {
    mode: "document",
    document: structuredClone(DOCUMENT_PRESET),
    spreadsheet: structuredClone(SPREADSHEET_PRESET),
    presentation: structuredClone(PRESENTATION_PRESET),
    comments: [
      {
        id: "cmt-initial-1",
        author: "Pavan",
        body: "Verify PgBouncer pool timeout value matches 15s before exporting the final runbook PDF.",
        mode: "document",
        createdAt: "2026-12-23T01:40:00.000Z",
        resolved: false,
      },
    ],
  };
}
