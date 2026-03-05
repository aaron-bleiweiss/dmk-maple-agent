import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { messageId } = await request.json();
    if (!messageId || typeof messageId !== "string") {
      return Response.json({ error: "messageId required" }, { status: 400 });
    }

    const db = getDb();
    await db.collection("chat_messages").doc(messageId).update({
      resolved: true,
    });

    return Response.json({ success: true });
  } catch (err) {
    console.error("Resolve error:", err);
    return Response.json({ error: "Failed to resolve" }, { status: 500 });
  }
}
