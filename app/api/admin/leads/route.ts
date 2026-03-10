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

    let query = db.collection("leads").orderBy("createdAt", "desc");
    if (statusFilter) {
      query = query.where("status", "==", statusFilter);
    }

    const snap = await query.get();
    const leads = snap.docs.map((doc) => {
      const data = doc.data();
      const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: doc.id,
        email: data.email || "",
        name: data.name || "",
        message: data.message || "",
        sessionId: data.sessionId || "",
        source: data.source || "widget",
        createdAt: createdAt && typeof createdAt.toMillis === "function"
          ? new Date(createdAt.toMillis()).toISOString()
          : data.createdAt || null,
        status: data.status || "new",
        notes: data.notes || "",
      };
    });

    return Response.json({ leads });
  } catch (err) {
    console.error("Admin leads error:", err);
    return Response.json({ error: "Failed to load leads" }, { status: 500 });
  }
}
