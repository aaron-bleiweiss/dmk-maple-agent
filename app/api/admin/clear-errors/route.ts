import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const snapshot = await db.collection("error_logs").get();

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    return Response.json({ success: true, deleted: snapshot.size });
  } catch (err) {
    console.error("Clear errors error:", err);
    return Response.json({ error: "Failed to clear errors" }, { status: 500 });
  }
}
