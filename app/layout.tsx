import type { Metadata, Viewport } from "next";
import { Playfair_Display, Crimson_Text } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";

const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap" });
const crimson = Crimson_Text({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-crimson", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "Politidex — The public record of power", template: "%s · Politidex" },
  description: SITE.tagline,
  applicationName: "Politidex",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Politidex", url: SITE.url, title: "Politidex — The public record of power",
    description: SITE.tagline, images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Politidex" }] },
  twitter: { card: "summary_large_image", title: "Politidex — The public record of power", description: SITE.tagline, images: ["/og-image.png"] },
  icons: { icon: [{ url: "/favicon.ico" }, { url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f8f6f0", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${playfair.variable} ${crimson.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
