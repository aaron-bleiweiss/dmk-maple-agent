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
    const snap = await db
      .collection("handoff_requests")
      .orderBy("createdAt", "desc")
      .get();

    const handoffs = snap.docs.map((doc) => {
      const data = doc.data();
      const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: doc.id,
        name: data.name || "",
        email: data.email || "",
        message: data.message || "",
        sessionId: data.sessionId || "",
        conversationContext: data.conversationContext || "",
        createdAt: createdAt && typeof createdAt.toMillis === "function"
          ? new Date(createdAt.toMillis()).toISOString()
          : data.createdAt || null,
        status: data.status || "pending",
        assignedTo: data.assignedTo || "",
        notes: data.notes || "",
      };
    });

    return Response.json({ handoffs });
  } catch (err) {
    console.error("Admin handoffs error:", err);
    return Response.json({ error: "Failed to load handoffs" }, { status: 500 });
  }
}
