"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { HoppLogo } from "@/components/ui";
import { LoginPanel } from "@/components/auth/LoginPanel";

export default function LoginPage() {
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-soft p-4 sm:p-6">
      <div className="grid w-full max-w-[900px] overflow-hidden rounded-lg border border-hairline bg-[#FFF4F6] shadow-airbnb md:grid-cols-[1.05fr_1fr]">
        {/* Left brand & illustration panel */}
        <div className="hidden flex-col justify-between px-9 pt-9 pb-0 md:flex">
          <div className="space-y-5">
            <HoppLogo />
            <h1 className="font-display text-[32px] font-bold leading-[1.15] tracking-[-0.025em] text-ink">
              Everything
              <br />
              Delivered in
              <span className="block text-rausch">minutes</span>
            </h1>
          </div>

          <div className="mt-6 flex items-end justify-start">
            <Image
              src="/auth/login-handoff.png"
              alt="Hopp delivery partner handing fresh groceries to a customer"
              width={772}
              height={654}
              priority
              className="block h-auto w-full max-w-[360px] select-none object-contain"
            />
          </div>
        </div>

        {/* Right white login card */}
        <div className="relative flex flex-col justify-center bg-canvas p-6 sm:m-3 sm:rounded-md sm:p-8">
          <Link
            href="/"
            aria-label="Close login"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition-colors hover:bg-surface-soft"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </Link>

          <div className="mb-4 flex justify-center md:hidden">
            <HoppLogo />
          </div>

          <LoginPanel onSuccess={() => router.push("/")} />
        </div>
      </div>
    </div>
  );
}
