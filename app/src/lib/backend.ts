/**
 * Server-side helper used by Next.js route handlers to proxy requests to the
 * Spring backend. The base URL is configurable via BACKEND_URL so the frontend
 * can be deployed independently of the API.
 */
export const BACKEND_URL =
  process.env.BACKEND_URL?.replace(/\/$/, "") ?? "http://localhost:8090";

interface ProxyOptions {
  method?: string;
  body?: unknown;
  searchParams?: URLSearchParams;
}

/**
 * Forwards a request to the Spring backend and normalizes the response so the
 * browser always receives JSON, even when the backend returns a ProblemDetail
 * error payload or is unreachable.
 */
export async function proxyToBackend(
  path: string,
  options: ProxyOptions = {},
): Promise<Response> {
  const { method = "GET", body, searchParams } = options;
  const query = searchParams && [...searchParams.keys()].length
    ? `?${searchParams.toString()}`
    : "";
  const url = `${BACKEND_URL}${path}${query}`;

  try {
    const upstream = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    const text = await upstream.text();
    const contentType =
      upstream.headers.get("content-type") ?? "application/json";

    if (upstream.ok) {
      return new Response(text, {
        status: upstream.status,
        headers: { "Content-Type": contentType },
      });
    }

    // Try to surface the backend's ProblemDetail message.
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
