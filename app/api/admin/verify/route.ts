import { NextRequest } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  return Response.json({
    authorized: true,
    email: admin.email,
    role: admin.role,
  });
}
