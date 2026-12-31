"use client";

import Link from "next/link";
import { CATEGORY_TILES } from "@/components/storefront/CategoryTileGrid";
import { HoppLogo } from "./HoppLogo";

const DELIVER_AREAS = [
  "Bengaluru",
  "Kolkata",
  "Chandannagar",
  "Salt Lake Sector V",
  "Rajarhat & New Town",
];

export function Footer() {
  const visibleCategories = CATEGORY_TILES.slice(0, 5);

  return (
    <footer className="mt-10 bg-ink text-white">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
        {/* 5-Column Compact Footer Grid */}
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {/* Brand Column */}
          <div className="col-span-2 sm:col-span-3 lg:col-span-1">
            <HoppLogo variant="light" />
            <p className="mt-2 text-[12px] leading-relaxed text-white/60">
              Groceries &amp; daily essentials delivered in minutes.
            </p>
          </div>

          {/* Categories (non-clickable) */}
          <div>
            <h3 className="text-[14px] font-semibold text-white">Categories</h3>
            <ul className="mt-3 space-y-1.5 text-[13px] text-white/65">
              {visibleCategories.map((tile) => (
                <li key={tile.id} className="select-text">
                  {tile.label}
                </li>
              ))}
            </ul>
          </div>

          {/* We deliver to (non-clickable) */}
          <div>
            <h3 className="text-[14px] font-semibold text-white">
              We deliver to
            </h3>
            <ul className="mt-3 space-y-1.5 text-[13px] text-white/65">
              {DELIVER_AREAS.map((city) => (
                <li key={city} className="select-text">
                  {city}
                </li>
              ))}
            </ul>
          </div>

          {/* Company / Portals */}
          <div>
            <h3 className="text-[14px] font-semibold text-white">Company</h3>
            <ul className="mt-3 space-y-1.5 text-[13px] text-white/70">
              <li>
                <Link href="/" className="transition-colors hover:text-white">
                  Hopp Storefront
                </Link>
              </li>
              <li>
                <Link
                  href="/orders"
                  className="transition-colors hover:text-white"
                >
                  Track Orders
                </Link>
              </li>
              <li>
                <Link
                  href="/account"
                  className="transition-colors hover:text-white"
                >
                  Hopp Wallet
                </Link>
              </li>
              <li>
                <Link
                  href="/admin"
                  className="transition-colors hover:text-white"
                >
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3 className="text-[14px] font-semibold text-white">Legal</h3>
            <ul className="mt-3 space-y-1.5 text-[13px] text-white/70">
              <li>
                <Link
                  href="/terms"
                  className="transition-colors hover:text-white"
                >
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link
                  href="/cookies"
                  className="transition-colors hover:text-white"
                >
                  Cookie Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="transition-colors hover:text-white"
                >
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact us */}
          <div>
            <h3 className="text-[14px] font-semibold text-white">Contact us</h3>
            <ul className="mt-3 space-y-1.5 text-[13px] text-white/70">
              <li>
                <Link
                  href="/orders"
                  className="transition-colors hover:text-white"
                >
                  Help &amp; Support
                </Link>
              </li>
              <li>
                <Link
                  href="/partner"
                  className="transition-colors hover:text-white"
                >
                  Partner with us
                </Link>
              </li>
              <li>
                <Link
                  href="/ride"
                  className="transition-colors hover:text-white"
                >
                  Ride with us
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Strip */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-[12px] text-white/60">
          <span>© 2026 Hopp Technologies Pvt. Ltd.</span>
          <span>Fast local delivery in minutes</span>
        </div>
      </div>
    </footer>
  );
}
