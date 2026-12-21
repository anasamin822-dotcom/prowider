"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps the dashboard current without a manual refresh.
 * Primary channel: server-sent events. Fallback: a slow poll if the stream
 * cannot connect (some proxies strip text/event-stream).
 */
export default function LiveRefresher() {
  const router = useRouter();
  const [mode, setMode] = useState<"connecting" | "live" | "polling">("connecting");

  useEffect(() => {
    let source: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let stopped = false;

    const startPolling = () => {
      if (poll || stopped) return;
      setMode("polling");
      poll = setInterval(() => router.refresh(), 8000);
    };

    try {
      source = new EventSource("/api/stream");
      source.addEventListener("ready", () => setMode("live"));
      source.addEventListener("leads", () => router.refresh());
      source.onerror = () => {
        // EventSource reconnects on its own; only fall back if it is fully closed.
        if (source && source.readyState === EventSource.CLOSED) startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      stopped = true;
      source?.close();
      if (poll) clearInterval(poll);
    };
  }, [router]);

  return (
    <span className={`chip ${mode === "live" ? "ok" : "warn"}`} title="Dashboard updates itself when a new lead is allocated">
      <span className="live-dot" />
      {mode === "live" ? "Live updates on" : mode === "polling" ? "Polling for updates" : "Connecting…"}
    </span>
  );
}
