import { getDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";
import { invalidateChatConfigCache } from "@/lib/chat-config";
import { FieldValue } from "firebase-admin/firestore";

async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_token")?.value;
  return token === process.env.ADMIN_PASSWORD;
}

export async function POST() {
  if (!(await isAuthenticated())) {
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
        toggledBy: "admin",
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
