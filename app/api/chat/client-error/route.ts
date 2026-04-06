import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";
import { FieldValue } from "firebase-admin/firestore";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 204 });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);
  if (!corsHeaders["Access-Control-Allow-Origin"]) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { error, sessionId, source, userMessage, detail } = body;

    if (!error || typeof error !== "string") {
      return Response.json(
        { error: "Error message is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getDb();
    await db.collection("error_logs").add({
      error: error.slice(0, 2000),
      stack: (body.stack || "").slice(0, 5000),
      endpoint: `client/${source || "unknown"}`,
      sessionId: sessionId || null,
      userMessage: userMessage ? String(userMessage).slice(0, 500) : null,
      detail: detail ? String(detail).slice(0, 500) : null,
      createdAt: FieldValue.serverTimestamp(),
    });

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch {
    return Response.json(
      { error: "Failed to log error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
