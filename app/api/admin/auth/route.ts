import { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();

    if (password !== process.env.ADMIN_PASSWORD) {
      return Response.json({ error: "Invalid password" }, { status: 401 });
    }

    const response = Response.json({ success: true });

    // Set cookie (24 hours)
    response.headers.set(
      "Set-Cookie",
      `admin_token=${encodeURIComponent(password)};Path=/;HttpOnly;SameSite=Strict;Max-Age=86400`
    );

    return response;
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
}
