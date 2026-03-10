import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";
import { getOpenAIClient } from "@/lib/chat/openai";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request) ?? new Response(null, { status: 200 });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const body = await request.json();
    const { name, email, message, sessionId, source } = body;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        { error: "Valid email is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getDb();
    const trimmedMessage = message?.trim() || "";

    // Get last 5 messages from session for context and auto-tagging
    let conversationContext = "";
    let conversationMessages: string[] = [];
    if (sessionId) {
      try {
        const messagesSnap = await db
          .collection("chat_messages")
          .where("sessionId", "==", sessionId)
          .orderBy("createdAt", "desc")
          .limit(5)
          .get();

        const msgs = messagesSnap.docs
          .map((doc) => {
            const data = doc.data();
            return `${data.role}: ${data.content}`;
          })
          .reverse();

        conversationContext = msgs.join("\n\n");
        conversationMessages = msgs;
      } catch {
        // silently fail context fetch
      }
    }

    const docRef = await db.collection("inquiries").add({
      name: name?.trim() || "",
      email: email.toLowerCase().trim(),
      message: trimmedMessage,
      sessionId: sessionId || "",
      source: source || "widget",
      type: "inquiry",
      autoTags: [],
      conversationContext,
      createdAt: new Date(),
      status: "new",
      notes: "",
    });

    // Fire-and-forget auto-tagging
    if (conversationMessages.length > 0) {
      autoTagInquiry(docRef.id, `Based on this conversation, classify the user's intent.\n\nConversation:\n${conversationMessages.join("\n")}`).catch(() => {});
    } else if (trimmedMessage) {
      autoTagInquiry(docRef.id, `Based on this inquiry, classify the user's intent.\n\nInquiry:\n${trimmedMessage}`).catch(() => {});
    } else {
      // No conversation or message — default tag
      db.collection("inquiries").doc(docRef.id).update({ autoTags: ["general-inquiry"] }).catch(() => {});
    }

    return Response.json({ success: true }, { headers: corsHeaders });
  } catch (err) {
    console.error("Inquiry error:", err);
    return Response.json(
      { error: "Failed to submit inquiry" },
      { status: 500, headers: corsHeaders }
    );
  }
}

async function autoTagInquiry(docId: string, context: string) {
  try {
    const openai = getOpenAIClient();
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Classify the user's intent. Return ONLY a JSON array of applicable tags from this list:
["potential-lead", "support-request", "product-inquiry", "treatment-inquiry", "clinic-search", "certification-inquiry", "pricing-question", "complaint"]

Return only the JSON array, nothing else.`,
        },
        {
          role: "user",
          content: context,
        },
      ],
      temperature: 0,
      max_tokens: 100,
    });

    const content = response.choices[0]?.message?.content?.trim() || "[]";
    const tags = JSON.parse(content);
    if (Array.isArray(tags)) {
      const db = getDb();
      await db.collection("inquiries").doc(docId).update({ autoTags: tags });
    }
  } catch {
    // silently fail auto-tagging
  }
}
