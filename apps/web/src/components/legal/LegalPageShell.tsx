"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer, HoppLogo } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

interface LegalPageShellProps {
  activeRoute: "/terms" | "/cookies" | "/privacy";
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: LegalSection[];
}

const LEGAL_TABS = [
  { href: "/terms" as const, label: "Terms & Conditions" },
  { href: "/cookies" as const, label: "Cookie Policy" },
  { href: "/privacy" as const, label: "Privacy Policy" },
];

export function LegalPageShell({
  activeRoute,
  title,
  subtitle,
  lastUpdated,
  sections,
}: LegalPageShellProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-hairline bg-canvas">
        <div className="mx-auto flex h-16 max-w-[960px] items-center justify-between px-4 sm:px-6">
          <HoppLogo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink hover:underline"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            Back to storefront
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[960px] px-4 py-10 sm:px-6">
        <nav
          aria-label="Legal documents"
          className="mb-8 flex flex-wrap gap-2 border-b border-hairline-soft pb-5"
        >
          {LEGAL_TABS.map((tab) => {
            const isActive = tab.href === activeRoute;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                  isActive
                    ? "border-rausch bg-rausch/10 text-rausch"
                    : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-b border-hairline-soft pb-6">
          <h1 className="font-display text-[28px] font-bold tracking-[-0.02em] text-ink">
            {title}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.5] text-muted">
            {subtitle}
          </p>
          <p className="mt-2 text-[12px] font-medium text-muted">
            Last updated: {lastUpdated}
          </p>
        </div>

        <div className="divide-y divide-hairline-soft">
          {sections.map((section, idx) => (
            <section key={section.title} className="py-6">
              <h2 className="text-[17px] font-semibold text-ink">
                {idx + 1}. {section.title}
              </h2>
              <div className="mt-2.5 space-y-3 text-[14px] leading-[1.65] text-body">
                {section.paragraphs.map((p, pIdx) => (
                  <p key={pIdx}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
