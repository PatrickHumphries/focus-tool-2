import type { Metadata, Viewport } from "next";
import { Nunito, Pixelify_Sans } from "next/font/google";
import "./globals.css";

const body = Nunito({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const brand = Pixelify_Sans({ subsets: ["latin"], variable: "--font-brand", weight: ["500", "700"], display: "swap" });

export const metadata: Metadata = {
  title: "Lamplit",
  description: "A lamplit bedroom to do real work in: focus timer, tasks, notebook, habits and calendar.",
};

export const viewport: Viewport = {
  themeColor: "#151021",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${body.variable} ${brand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
