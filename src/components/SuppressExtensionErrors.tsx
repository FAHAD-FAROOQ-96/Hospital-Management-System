"use client";

import { useEffect } from "react";

/**
 * Suppresses noisy unhandledRejection errors from browser extensions
 * (e.g. MetaMask, Phantom, etc.) that inject scripts into every page.
 * These errors are harmless to the app and would otherwise pollute the
 * Next.js dev overlay.
 */
export default function SuppressExtensionErrors() {
  useEffect(() => {
    const handler = (event: PromiseRejectionEvent) => {
      const msg = event?.reason?.message ?? event?.reason ?? "";
      const stack = event?.reason?.stack ?? "";

      // Suppress errors that originate from chrome-extension:// scripts
      if (
        typeof msg === "string" &&
        (msg.includes("MetaMask") ||
          msg.includes("Failed to connect") ||
          stack.includes("chrome-extension://"))
      ) {
        event.preventDefault();
      }
    };

    window.addEventListener("unhandledrejection", handler);
    return () => window.removeEventListener("unhandledrejection", handler);
  }, []);

  return null;
}
