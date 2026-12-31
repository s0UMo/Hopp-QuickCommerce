import type { Metadata, Viewport } from "next";
import * as React from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { DemoRoleBanner } from "@/components/auth/DemoRoleBanner";
import { RouteTransitionIndicator } from "@/components/ui/RouteTransitionIndicator";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const chillax = localFont({
  src: "./fonts/Chillax-Variable.woff2",
  variable: "--font-chillax",
  weight: "200 700",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Hopp — Groceries & Daily Essentials in Minutes",
    template: "%s | Hopp",
  },
  description:
    "Fresh groceries, dairy, snacks, and daily essentials delivered from your nearest Hopp micro-warehouse in minutes.",
  keywords: [
    "Hopp",
    "quick commerce",
    "grocery delivery",
    "instant delivery",
    "daily essentials",
  ],
  openGraph: {
    type: "website",
    siteName: "Hopp",
    title: "Hopp — Groceries & Daily Essentials in Minutes",
    description:
      "Fresh groceries, dairy, snacks, and daily essentials delivered from your nearest Hopp micro-warehouse.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hopp — Groceries & Daily Essentials in Minutes",
    description:
      "Fresh groceries, dairy, snacks, and daily essentials delivered in minutes.",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff385c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${chillax.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <React.Suspense fallback={null}>
          <RouteTransitionIndicator />
        </React.Suspense>
        <AuthProvider>
          <DemoRoleBanner />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
