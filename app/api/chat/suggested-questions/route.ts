import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 204 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("suggested-questions").get();

    const questions = doc.exists ? doc.data()?.questions || [] : [];

    return Response.json({ questions }, { headers: corsHeaders });
  } catch (err) {
    console.error("GET chat/suggested-questions error:", err);
    return Response.json(
      { questions: [] },
      { headers: corsHeaders }
    );
  }
}
