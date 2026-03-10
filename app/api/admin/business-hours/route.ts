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
    const { enabled, timezone, schedule, afterHoursMessage } = body;

    const db = getDb();
    await db.collection("config").doc("business-hours").set(
      {
        enabled: !!enabled,
        timezone: timezone || "America/Los_Angeles",
        schedule: schedule || {},
        afterHoursMessage: afterHoursMessage || "",
        updatedAt: new Date().toISOString(),
        updatedBy: admin.email,
      },
      { merge: true }
    );

    return Response.json({ success: true });
  } catch (err) {
    console.error("Save business hours error:", err);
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
    const doc = await db.collection("config").doc("business-hours").get();

    if (!doc.exists) {
      return Response.json({
        enabled: false,
        timezone: "America/Los_Angeles",
        schedule: {
          monday: { open: "09:00", close: "17:00", enabled: true },
          tuesday: { open: "09:00", close: "17:00", enabled: true },
          wednesday: { open: "09:00", close: "17:00", enabled: true },
          thursday: { open: "09:00", close: "17:00", enabled: true },
          friday: { open: "09:00", close: "17:00", enabled: true },
          saturday: { enabled: false },
          sunday: { enabled: false },
        },
        afterHoursMessage: "Thanks for reaching out! Our team is available Monday-Friday 9AM-5PM PST. Feel free to browse our website or leave your question and we will get back to you.",
      });
    }

    return Response.json(doc.data());
  } catch (err) {
    console.error("Load business hours error:", err);
    return Response.json({ error: "Failed to load" }, { status: 500 });
  }
}
