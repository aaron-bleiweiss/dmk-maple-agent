import { NextRequest } from "next/server";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  return Response.json(
    {
      status: "ok",
      chatEnabled: process.env.CHAT_ENABLED === "true",
      timestamp: new Date().toISOString(),
    },
    { headers: corsHeaders }
  );
}
