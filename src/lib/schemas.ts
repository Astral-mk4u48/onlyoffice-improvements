import { z } from "zod";

export const WorkspaceModeSchema = z.enum([
  "document",
  "spreadsheet",
  "presentation",
]);
export type WorkspaceMode = z.infer<typeof WorkspaceModeSchema>;

export const PageSizeSchema = z.enum(["A4", "Letter"]);
export type PageSize = z.infer<typeof PageSizeSchema>;

export const MarginPresetSchema = z.enum(["normal", "narrow", "wide"]);
export type MarginPreset = z.infer<typeof MarginPresetSchema>;

export const DocumentPayloadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  html: z.string().max(250_000),
  pageSize: PageSizeSchema.default("A4"),
  margins: MarginPresetSchema.default("normal"),
  fontSize: z.number().int().min(10).max(16).default(11),
  author: z.string().trim().min(1).max(80).default("Pavan"),
});
export type DocumentPayload = z.infer<typeof DocumentPayloadSchema>;

export const CellFormatSchema = z.enum([
  "text",
  "number",
  "currency",
  "percent",
]);
export type CellFormat = z.infer<typeof CellFormatSchema>;

export const CellAlignSchema = z.enum(["left", "center", "right"]);
export type CellAlign = z.infer<typeof CellAlignSchema>;

export const SpreadsheetCellSchema = z.object({
  raw: z.string().max(500),
  bold: z.boolean().optional(),
  align: CellAlignSchema.optional(),
  format: CellFormatSchema.optional(),
});
export type SpreadsheetCell = z.infer<typeof SpreadsheetCellSchema>;

export const SpreadsheetPayloadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  columns: z.array(z.string().max(40)).min(1).max(26),
  rows: z.array(z.array(SpreadsheetCellSchema).max(26)).min(1).max(100),
});
export type SpreadsheetPayload = z.infer<typeof SpreadsheetPayloadSchema>;

export const SlideLayoutSchema = z.enum([
  "title",
  "bullets",
  "two-column",
  "metric",
]);
export type SlideLayout = z.infer<typeof SlideLayoutSchema>;

export const SlideItemSchema = z.object({
  id: z.string().min(1).max(64),
  layout: SlideLayoutSchema,
  title: z.string().max(180),
  subtitle: z.string().max(240),
  body: z.string().max(4000),
  secondaryBody: z.string().max(4000).default(""),
  notes: z.string().max(2000).default(""),
});
export type SlideItem = z.infer<typeof SlideItemSchema>;

export const PresentationPayloadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  slides: z.array(SlideItemSchema).min(1).max(40),
});
export type PresentationPayload = z.infer<typeof PresentationPayloadSchema>;

export const CommentItemSchema = z.object({
  id: z.string().min(1).max(64),
  author: z.string().trim().min(1).max(60),
  body: z.string().trim().min(1).max(1000),
  mode: WorkspaceModeSchema,
  createdAt: z.string(),
  resolved: z.boolean().default(false),
});
export type CommentItem = z.infer<typeof CommentItemSchema>;

export const ParticipantSchema = z.object({
  clientId: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  mode: WorkspaceModeSchema,
  lastSeen: z.number(),
});
export type Participant = z.infer<typeof ParticipantSchema>;

export const WorkspaceStateSchema = z.object({
  mode: WorkspaceModeSchema,
  document: DocumentPayloadSchema,
  spreadsheet: SpreadsheetPayloadSchema,
  presentation: PresentationPayloadSchema,
  comments: z.array(CommentItemSchema).max(200).default([]),
});
export type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;

export const ExportFormatSchema = z.enum([
  "pdf",
  "docx",
  "markdown",
  "html",
  "csv",
  "json",
]);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;

export const ExportRequestSchema = z.object({
  mode: WorkspaceModeSchema,
  format: ExportFormatSchema,
  document: DocumentPayloadSchema.optional(),
  spreadsheet: SpreadsheetPayloadSchema.optional(),
  presentation: PresentationPayloadSchema.optional(),
  includeSpeakerNotes: z.boolean().optional().default(true),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

export const CollabCreateRequestSchema = z.object({
  clientId: z.string().min(1).max(64),
  clientName: z.string().trim().min(1).max(60),
  state: WorkspaceStateSchema,
});

export const CollabSyncRequestSchema = z.object({
  clientId: z.string().min(1).max(64),
  clientName: z.string().trim().min(1).max(60),
  baseRevision: z.number().int().min(0),
  state: WorkspaceStateSchema.optional(),
  comment: z
    .object({
      author: z.string().trim().min(1).max(60),
      body: z.string().trim().min(1).max(1000),
      mode: WorkspaceModeSchema,
    })
    .optional(),
  resolveCommentId: z.string().min(1).max(64).optional(),
});

export const RoomIdParamSchema = z
  .string()
  .regex(/^[a-z0-9-]{4,32}$/, "Room ID must be 4-32 lowercase alphanumeric characters or hyphens");
