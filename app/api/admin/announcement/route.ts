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
    const { enabled, text, style } = body;

    const db = getDb();
    await db.collection("config").doc("announcement").set({
      enabled: !!enabled,
      text: text || "",
      style: style || "info",
      updatedAt: new Date().toISOString(),
      updatedBy: admin.email,
    });

    return Response.json({ success: true });
  } catch (err) {
    console.error("Save announcement error:", err);
    return Response.json({ error: "Failed to save" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("announcement").get();

    if (!doc.exists) {
      return Response.json({ enabled: false, text: "", style: "info" });
    }

    return Response.json(doc.data());
  } catch (err) {
    console.error("Load announcement error:", err);
    return Response.json({ error: "Failed to load" }, { status: 500 });
  }
}
