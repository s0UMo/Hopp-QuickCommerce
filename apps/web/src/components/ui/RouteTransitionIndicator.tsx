"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function RouteTransitionIndicator() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentUrl = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ""}`;

  const [navigating, setNavigating] = React.useState(false);
  const [showBlur, setShowBlur] = React.useState(false);
  const [progress, setProgress] = React.useState(0);

  const blurTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(
    null
  );
  const prevUrlRef = React.useRef(currentUrl);

  const clearAllTimers = React.useCallback(() => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (trickleTimerRef.current) {
      clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
  }, []);

  const stopTransition = React.useCallback(() => {
    clearAllTimers();
    setProgress(100);
    setShowBlur(false);
    const doneTimer = setTimeout(() => {
      setNavigating(false);
      setProgress(0);
    }, 180);
    return () => clearTimeout(doneTimer);
  }, [clearAllTimers]);

  const startTransition = React.useCallback(() => {
    clearAllTimers();
    setNavigating(true);
    setProgress(22);

    // Subtle page blur appears if transition takes longer than 100ms
    blurTimerRef.current = setTimeout(() => {
      setShowBlur(true);
    }, 100);

    // Smooth trickle up to 88% while waiting
    trickleTimerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 88) return prev;
        const step = prev < 50 ? 12 : prev < 75 ? 6 : 2;
        return Math.min(88, prev + step);
      });
    }, 180);

    // Safety reset so the overlay can never get stuck
    safetyTimerRef.current = setTimeout(() => {
      stopTransition();
    }, 8000);
  }, [clearAllTimers, stopTransition]);

  // Complete transition whenever route URL changes
  React.useEffect(() => {
    if (prevUrlRef.current !== currentUrl) {
      prevUrlRef.current = currentUrl;
      stopTransition();
    }
  }, [currentUrl, stopTransition]);

  // Detect internal link clicks and imperative router navigations
  React.useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      const targetAttr = anchor.getAttribute("target");
      if (
        !href ||
        targetAttr === "_blank" ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) {
        return;
      }

      try {
        const dest = new URL(href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const destPath = `${dest.pathname}${dest.search}`;
        const nowPath = `${window.location.pathname}${window.location.search}`;
        if (destPath !== nowPath) {
          startTransition();
        }
      } catch {
        // Ignore malformed hrefs
      }
    };

    const origPushState = window.history.pushState.bind(window.history);
    const origReplaceState = window.history.replaceState.bind(window.history);

    window.history.pushState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null
    ) {
      if (url) {
        try {
          const dest = new URL(String(url), window.location.origin);
          const destPath = `${dest.pathname}${dest.search}`;
          const nowPath = `${window.location.pathname}${window.location.search}`;
          if (destPath !== nowPath) {
            queueMicrotask(startTransition);
          }
        } catch {
          // Ignore
        }
      }
      return origPushState(data, unused, url);
    };

    window.history.replaceState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null
    ) {
      if (url) {
        try {
          const dest = new URL(String(url), window.location.origin);
          const destPath = `${dest.pathname}${dest.search}`;
          const nowPath = `${window.location.pathname}${window.location.search}`;
          if (destPath !== nowPath) {
            queueMicrotask(startTransition);
          }
        } catch {
          // Ignore
        }
      }
      return origReplaceState(data, unused, url);
    };

    const onPopState = () => {
      queueMicrotask(startTransition);
    };

    document.addEventListener("click", onDocumentClick, true);
    window.addEventListener("popstate", onPopState);

    return () => {
      document.removeEventListener("click", onDocumentClick, true);
      window.removeEventListener("popstate", onPopState);
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
      clearAllTimers();
    };
  }, [startTransition, clearAllTimers]);

  if (!navigating) return null;

  return (
    <>
      {/* Top Rausch Load Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[3000] h-[3px] bg-transparent"
      >
        <div
          className="h-full bg-rausch transition-[width] duration-200 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Subtle Page Blur Overlay while page loads */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[2900] bg-canvas/45 transition-opacity duration-150 ${
          showBlur ? "opacity-100 backdrop-blur-[2.5px]" : "opacity-0"
        }`}
      />
    </>
  );
}
