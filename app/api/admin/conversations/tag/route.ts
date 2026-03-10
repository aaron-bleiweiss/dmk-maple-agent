import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { sessionId, tags } = body;

    if (!sessionId) {
      return Response.json({ error: "sessionId is required" }, { status: 400 });
    }

    const db = getDb();
    const snap = await db
      .collection("chat_sessions")
      .where("sessionId", "==", sessionId)
      .limit(1)
      .get();

    if (snap.empty) {
      return Response.json({ error: "Session not found" }, { status: 404 });
    }

    await snap.docs[0].ref.update({
      tags: Array.isArray(tags) ? tags : [],
    });

    return Response.json({ success: true });
  } catch (err) {
    console.error("Tag conversation error:", err);
    return Response.json({ error: "Failed to tag" }, { status: 500 });
  }
}
