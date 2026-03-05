import { NextRequest } from "next/server";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";
import { isChatEnabled } from "@/lib/chat-config";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);
  const enabled = await isChatEnabled();

  return Response.json(
    {
      status: enabled ? "ok" : "disabled",
      chatEnabled: enabled,
      timestamp: new Date().toISOString(),
    },
    { headers: corsHeaders }
  );
}
