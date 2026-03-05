import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";

async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_token")?.value;
  return token === process.env.ADMIN_PASSWORD;
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) {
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
