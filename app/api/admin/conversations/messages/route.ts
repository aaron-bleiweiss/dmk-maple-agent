import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function GET(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId");

    if (!sessionId) {
      return Response.json({ error: "sessionId is required" }, { status: 400 });
    }

    const messagesSnap = await db
      .collection("chat_messages")
      .where("sessionId", "==", sessionId)
      .orderBy("createdAt", "asc")
      .get();

    const messages = messagesSnap.docs.map((doc) => {
      const data = doc.data();
      const createdAt = data.createdAt as { toMillis: () => number } | undefined;
      return {
        id: doc.id,
        role: data.role || "user",
        content: data.content || "",
        flagged: data.flagged === true,
        resolved: data.resolved === true,
        createdAt: createdAt && typeof createdAt.toMillis === "function"
          ? new Date(createdAt.toMillis()).toISOString()
          : null,
        responseTimeMs: data.responseTimeMs || null,
        tokensUsed: data.tokensUsed || null,
      };
    });

    return Response.json({ messages });
  } catch (err) {
    console.error("Admin conversation messages error:", err);
    return Response.json({ error: "Failed to load messages" }, { status: 500 });
  }
}
