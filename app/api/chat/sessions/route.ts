import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 204 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);
  if (!corsHeaders["Access-Control-Allow-Origin"]) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const sessionIdsParam = searchParams.get("sessionIds");

  if (!sessionIdsParam) {
    return Response.json({ sessions: [] }, { headers: corsHeaders });
  }

  const sessionIds = sessionIdsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (sessionIds.length === 0) {
    return Response.json({ sessions: [] }, { headers: corsHeaders });
  }

  // Firestore "in" queries support max 30 items
  const limitedIds = sessionIds.slice(0, 30);

  try {
    const db = getDb();
    const sessionsQuery = await db
      .collection("chat_sessions")
      .where("sessionId", "in", limitedIds)
      .get();

    const sessions = sessionsQuery.docs.map((doc) => {
      const data = doc.data();
      return {
        sessionId: data.sessionId,
        title: data.title || "",
        lastMessageAt: data.lastMessageAt?.toMillis?.() || null,
        messageCount: data.messageCount || 0,
      };
    });

    return Response.json({ sessions }, { headers: corsHeaders });
  } catch (err) {
    console.error("Error loading sessions:", err);
    return Response.json(
      { error: "Failed to load sessions" },
      { status: 500, headers: corsHeaders }
    );
  }
}
