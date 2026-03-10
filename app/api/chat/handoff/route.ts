import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request) ?? new Response(null, { status: 200 });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const body = await request.json();
    const { name, email, message, sessionId } = body;

    if (!name?.trim()) {
      return Response.json(
        { error: "Name is required" },
        { status: 400, headers: corsHeaders }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        { error: "Valid email is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Get last 3 messages from session for context
    let conversationContext = "";
    if (sessionId) {
      try {
        const db = getDb();
        const messagesSnap = await db
          .collection("chat_messages")
          .where("sessionId", "==", sessionId)
          .orderBy("createdAt", "desc")
          .limit(3)
          .get();

        const msgs = messagesSnap.docs
          .map((doc) => {
            const data = doc.data();
            return `${data.role}: ${data.content}`;
          })
          .reverse();

        conversationContext = msgs.join("\n\n");
      } catch {
        // silently fail context fetch
      }
    }

    const db = getDb();
    await db.collection("handoff_requests").add({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      message: message?.trim() || "",
      sessionId: sessionId || "",
      conversationContext,
      createdAt: new Date(),
      status: "pending",
      assignedTo: "",
      notes: "",
    });

    return Response.json({ success: true }, { headers: corsHeaders });
  } catch (err) {
    console.error("Handoff error:", err);
    return Response.json(
      { error: "Failed to submit request" },
      { status: 500, headers: corsHeaders }
    );
  }
}
