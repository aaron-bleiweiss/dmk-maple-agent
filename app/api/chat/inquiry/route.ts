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

    // Get last 5 messages from session for context and auto-tagging
    let conversationContext = "";
    let conversationMessages: string[] = [];
    if (sessionId) {
      try {
        console.log("[inquiry] Fetching messages for sessionId:", sessionId);
        const messagesSnap = await db
          .collection("chat_messages")
          .where("sessionId", "==", sessionId)
          .orderBy("createdAt", "desc")
          .limit(5)
          .get();

        console.log("[inquiry] Messages found:", messagesSnap.docs.length);
        const msgs = messagesSnap.docs
          .map((doc) => {
            const data = doc.data();
            return `${data.role}: ${data.content}`;
          })
          .reverse();

        conversationContext = msgs.join("\n\n");
        conversationMessages = msgs;
      } catch (err) {
        console.error("[inquiry] Failed to fetch messages:", err);
      }
    } else {
      console.log("[inquiry] No sessionId provided, skipping message fetch");
    }

    const docRef = await db.collection("inquiries").add({
      name: name?.trim() || "",
      email: email.toLowerCase().trim(),
      message: message?.trim() || "",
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
      autoTagInquiry(docRef.id, conversationMessages).catch(() => {});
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

async function autoTagInquiry(docId: string, messages: string[]) {
  const prompt = `Conversation:\n${messages.join("\n")}`;
  console.log("[inquiry] Auto-tagging docId:", docId);
  console.log("[inquiry] Tagging prompt:", prompt);
  try {
    const openai = getOpenAIClient();
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `Based on this conversation, classify the user's intent. Return ONLY a JSON array of applicable tags from this list:
["potential-lead", "support-request", "product-inquiry", "treatment-inquiry", "clinic-search", "certification-inquiry", "pricing-question", "complaint"]

Return only the JSON array, nothing else.`,
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0,
      max_tokens: 100,
    });

    const content = response.choices[0]?.message?.content?.trim() || "[]";
    console.log("[inquiry] GPT response:", content);
    const tags = JSON.parse(content);
    if (Array.isArray(tags)) {
      const db = getDb();
      await db.collection("inquiries").doc(docId).update({ autoTags: tags });
      console.log("[inquiry] Tags saved:", tags);
    }
  } catch (err) {
    console.error("[inquiry] Auto-tagging failed:", err);
  }
}
