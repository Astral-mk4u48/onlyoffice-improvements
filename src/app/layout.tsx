import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "./globals.css";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL ?? "https://onlyoffice-improvements.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: "OnlyOffice Enhancements | Collaborative Document, Spreadsheet & Slide Workbench",
  description:
    "Open-source multi-format office workspace with live room collaboration, spreadsheet formula engine, slide deck studio, track-changes diff, and validated PDF/OOXML export.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "OnlyOffice Enhancements",
    description:
      "Multi-format office utility for editing documents, formula spreadsheets, and presentation decks with live room collaboration and PDF/DOCX export.",
    url: appUrl,
    siteName: "OnlyOffice Enhancements",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "OnlyOffice Enhancements",
    description:
      "Edit documents, formula spreadsheets, and slide decks with live room sync, keyboard shortcuts, and validated PDF/OOXML export.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F4C81",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-[100svh] bg-canvas text-ink font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
