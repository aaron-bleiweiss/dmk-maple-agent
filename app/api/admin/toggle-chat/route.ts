import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";
import { invalidateChatConfigCache } from "@/lib/chat-config";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const docRef = db.collection("config").doc("chat");
    const doc = await docRef.get();

    const currentEnabled = doc.exists ? doc.data()?.enabled !== false : true;
    const newEnabled = !currentEnabled;

    await docRef.set(
      {
        enabled: newEnabled,
        toggledAt: FieldValue.serverTimestamp(),
        toggledBy: admin.email,
      },
      { merge: true }
    );

    invalidateChatConfigCache();

    return Response.json({
      enabled: newEnabled,
      toggledAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Toggle chat error:", err);
    return Response.json({ error: "Failed to toggle" }, { status: 500 });
  }
}
