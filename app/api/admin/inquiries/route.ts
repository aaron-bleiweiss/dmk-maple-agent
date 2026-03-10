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
    const statusFilter = url.searchParams.get("status");
    const tagFilter = url.searchParams.get("tag");

    let query = db.collection("inquiries").orderBy("createdAt", "desc");
    if (statusFilter) {
      query = query.where("status", "==", statusFilter);
    }

    const snap = await query.get();
    let inquiries = snap.docs.map((doc) => {
      const data = doc.data();
      const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: doc.id,
        name: data.name || "",
        email: data.email || "",
        message: data.message || "",
        sessionId: data.sessionId || "",
        source: data.source || "widget",
        type: data.type || "inquiry",
        autoTags: data.autoTags || [],
        conversationContext: data.conversationContext || "",
        createdAt: createdAt && typeof createdAt.toMillis === "function"
          ? new Date(createdAt.toMillis()).toISOString()
          : data.createdAt || null,
        status: data.status || "new",
        notes: data.notes || "",
      };
    });

    if (tagFilter) {
      inquiries = inquiries.filter((i) => i.autoTags.includes(tagFilter));
    }

    return Response.json({ inquiries });
  } catch (err) {
    console.error("Admin inquiries error:", err);
    return Response.json({ error: "Failed to load inquiries" }, { status: 500 });
  }
}
