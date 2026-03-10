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
    const { leadId, status, notes } = body;

    if (!leadId) {
      return Response.json({ error: "leadId is required" }, { status: 400 });
    }

    const db = getDb();
    const updates: Record<string, string> = {};
    if (status) updates.status = status;
    if (notes !== undefined) updates.notes = notes;
    updates.updatedAt = new Date().toISOString();
    updates.updatedBy = admin.email;

    await db.collection("leads").doc(leadId).update(updates);

    return Response.json({ success: true });
  } catch (err) {
    console.error("Update lead error:", err);
    return Response.json({ error: "Failed to update lead" }, { status: 500 });
  }
}
