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
  const sessionId = searchParams.get("sessionId");

  if (!sessionId) {
    return Response.json(
      { session: null, messages: [] },
      { headers: corsHeaders }
    );
  }

  try {
    const db = getDb();

    // Find session
    const sessionQuery = await db
      .collection("chat_sessions")
      .where("sessionId", "==", sessionId)
      .limit(1)
      .get();

    if (sessionQuery.empty) {
      return Response.json(
        { session: null, messages: [] },
        { headers: corsHeaders }
      );
    }

    const sessionDoc = sessionQuery.docs[0];
    const session = { id: sessionDoc.id, ...sessionDoc.data() };

    // Get messages ordered by createdAt
    const messagesQuery = await db
      .collection("chat_messages")
      .where("sessionId", "==", sessionId)
      .orderBy("createdAt", "asc")
      .get();

    const messages = messagesQuery.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return Response.json({ session, messages }, { headers: corsHeaders });
  } catch (err) {
    console.error("Error loading chat history:", err);
    return Response.json(
      { error: "Failed to load chat history" },
      { status: 500, headers: corsHeaders }
    );
  }
}
