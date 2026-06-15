import { BACKEND_URL } from "@/lib/backend";

// Streaming responses must never be statically optimized or buffered.
export const dynamic = "force-dynamic";

/**
 * Streaming proxy for the backend NDJSON document endpoint. Unlike the JSON
 * proxy helper (which buffers the whole body), this pipes the upstream stream
 * straight through so the browser receives documents as they are produced.
 */
export async function POST(request: Request) {
  const body = await request.text();
  const url = `${BACKEND_URL}/api/stream/documents`;

  try {
    const upstream = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body,
      cache: "no-store",
    });

    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text();
      let message = `Backend responded with ${upstream.status}`;
      try {
        const parsed = JSON.parse(text);
        message = parsed.detail || parsed.title || parsed.message || message;
      } catch {
        if (text) message = text;
      }
      return Response.json(
        { status: upstream.status, message },
        { status: upstream.status },
      );
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to reach the backend API";
    return Response.json(
      {
        status: 502,
        message: `Cannot reach backend at ${BACKEND_URL}: ${message}`,
      },
      { status: 502 },
    );
  }
}
