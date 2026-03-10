import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request) ?? new Response(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("announcement").get();

    if (!doc.exists) {
      return Response.json({ enabled: false }, { headers: corsHeaders });
    }

    const data = doc.data()!;
    if (!data.enabled) {
      return Response.json({ enabled: false }, { headers: corsHeaders });
    }

    return Response.json(
      { enabled: true, text: data.text || "", style: data.style || "info" },
      { headers: corsHeaders }
    );
  } catch (err) {
    console.error("Announcement error:", err);
    return Response.json({ enabled: false }, { headers: corsHeaders, status: 500 });
  }
}
