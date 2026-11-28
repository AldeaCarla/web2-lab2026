import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({ src: "./fonts/InterVariable.woff2", weight: "100 900", variable: "--inter", display: "swap" });

export const metadata: Metadata = {
  title: "P25 – Reconciliere bancară",
  description: "Aplicație demonstrativă pentru reconcilierea bancară a unei asociații.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
