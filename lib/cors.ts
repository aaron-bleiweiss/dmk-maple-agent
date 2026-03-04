import { NextRequest, NextResponse } from "next/server";

const ALLOWED_ORIGINS = [
  process.env.ALLOWED_ORIGIN?.replace(/\/$/, ""),
  "http://localhost:3001",
  // Browsers send origin "null" (as a string) for file:// URLs — needed for local widget testing
  ...(process.env.NODE_ENV !== "production" ? ["null"] : []),
].filter(Boolean) as string[];

export function getCorsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin");

  // No Origin header = same-origin request or non-browser request — allow it
  if (!origin) {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
  }

  // Allow same-origin requests (full page chat calling its own API)
  const requestUrl = new URL(request.url);
  const isSameOrigin = origin === requestUrl.origin;

  // Allow "null" origin for file:// URLs during local testing
  const isNullOrigin = origin === "null";

  const isAllowed =
    isSameOrigin ||
    isNullOrigin ||
    ALLOWED_ORIGINS.some(
      (allowed) => origin === allowed || origin.startsWith(allowed)
    );

  if (!isAllowed) {
    return {};
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export function handleCorsOptions(request: NextRequest): NextResponse | null {
  if (request.method === "OPTIONS") {
    const headers = getCorsHeaders(request);
    if (!headers["Access-Control-Allow-Origin"]) {
      return new NextResponse(null, { status: 403 });
    }
    return new NextResponse(null, { status: 200, headers });
  }
  return null;
}
