import { activityCursor } from "@/lib/providers";

export const dynamic = "force-dynamic";
export const maxDuration = 55;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Server-Sent Events feed for the dashboard.
 *
 * The stream holds a short-lived connection (serverless friendly) and pushes a
 * `leads` event whenever the newest lead timestamp moves. The browser reconnects
 * automatically, so the dashboard updates without a manual refresh.
 */
export async function GET() {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const push = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      let last = await activityCursor();
      push(`event: ready\ndata: ${JSON.stringify({ cursor: last })}\n\n`);

      const startedAt = Date.now();
      while (!closed && Date.now() - startedAt < 45_000) {
        await sleep(2_000);
        if (closed) break;
        try {
          const cursor = await activityCursor();
          if (cursor !== last) {
            last = cursor;
            push(`event: leads\ndata: ${JSON.stringify({ cursor, at: new Date().toISOString() })}\n\n`);
          } else {
            push(`: keep-alive\n\n`);
          }
        } catch {
          closed = true;
        }
      }
      try {
        controller.close();
      } catch {
        /* already closed by the client */
      }
    },
    cancel() {
      /* the client went away */
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
