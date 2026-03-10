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
    const { inquiryId, status, notes, tags } = body;

    if (!inquiryId) {
      return Response.json({ error: "inquiryId is required" }, { status: 400 });
    }

    const db = getDb();
    const updates: Record<string, unknown> = {};
    if (status) updates.status = status;
    if (notes !== undefined) updates.notes = notes;
    if (tags !== undefined) updates.autoTags = tags;
    updates.updatedAt = new Date().toISOString();
    updates.updatedBy = admin.email;

    await db.collection("inquiries").doc(inquiryId).update(updates);

    return Response.json({ success: true });
  } catch (err) {
    console.error("Update inquiry error:", err);
    return Response.json({ error: "Failed to update inquiry" }, { status: 500 });
  }
}
