import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "OnlyOffice Enhancements - Collaborative Multi-Format Office Workspace";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F6F7F8",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          borderTop: "8px solid #0F4C81",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "8px",
              backgroundColor: "#0F4C81",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#FFFFFF",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            OO
          </div>
          <span style={{ fontSize: "24px", fontWeight: 700, color: "#111827" }}>
            OnlyOffice Enhancements
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "920px" }}>
          <div
            style={{
              fontSize: "52px",
              fontWeight: 700,
              color: "#111827",
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
            }}
          >
            Documents, Spreadsheets, and Slides with Live Sync and PDF Export
          </div>
          <div style={{ fontSize: "24px", color: "#4B5563", lineHeight: 1.45 }}>
            Tabbed open-source office utility with formula evaluation, multi-tab collaboration rooms, track-changes diff, and OOXML/PDF generation.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid #E2E6EA",
            paddingTop: "24px",
            fontSize: "18px",
            color: "#4B5563",
          }}
        >
          <span>Document (DOCX / PDF)  |  Spreadsheet (Formulas / CSV)  |  Presentation (16:9 PDF)</span>
          <span style={{ color: "#0F4C81", fontWeight: 600 }}>onlyoffice-improvements.vercel.app</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
