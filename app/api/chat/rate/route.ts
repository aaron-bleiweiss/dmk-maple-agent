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
    const { sessionId, rating } = await request.json();

    if (!sessionId || !["positive", "negative"].includes(rating)) {
      return Response.json(
        { error: "sessionId and rating (positive|negative) required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getDb();
    const sessionsRef = db.collection("chat_sessions");
    const sessionQuery = await sessionsRef
      .where("sessionId", "==", sessionId)
      .limit(1)
      .get();

    if (sessionQuery.empty) {
      return Response.json(
        { error: "Session not found" },
        { status: 404, headers: corsHeaders }
      );
    }

    const sessionDoc = sessionQuery.docs[0];
    const sessionData = sessionDoc.data();

    // Only allow one rating per session
    if (sessionData.rating) {
      return Response.json({ success: true, alreadyRated: true }, { headers: corsHeaders });
    }

    await sessionDoc.ref.update({
      rating,
      ratedAt: FieldValue.serverTimestamp(),
    });

    return Response.json({ success: true }, { headers: corsHeaders });
  } catch (err) {
    console.error("POST chat/rate error:", err);
    return Response.json(
      { error: "Failed to save rating" },
      { status: 500, headers: corsHeaders }
    );
  }
}
