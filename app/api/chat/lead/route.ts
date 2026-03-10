import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request) ?? new Response(null, { status: 200 });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const body = await request.json();
    const { email, name, message, sessionId, source } = body;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        { error: "Valid email is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getDb();
    await db.collection("leads").add({
      email: email.toLowerCase().trim(),
      name: name?.trim() || "",
      message: message?.trim() || "",
      sessionId: sessionId || "",
      source: source || "widget",
      createdAt: new Date(),
      status: "new",
      notes: "",
    });

    return Response.json({ success: true }, { headers: corsHeaders });
  } catch (err) {
    console.error("Lead capture error:", err);
    return Response.json(
      { error: "Failed to save lead" },
      { status: 500, headers: corsHeaders }
    );
  }
}
