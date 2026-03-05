import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";

async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_token")?.value;
  return token === process.env.ADMIN_PASSWORD;
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const snap = await db
      .collection("kb_versions")
      .orderBy("savedAt", "desc")
      .limit(10)
      .get();

    const versions = snap.docs.map((doc) => {
      const data = doc.data();
      const ts = data.savedAt as { toMillis: () => number } | undefined;
      return {
        id: doc.id,
        savedAt: ts && typeof ts.toMillis === "function"
          ? new Date(ts.toMillis()).toISOString()
          : null,
        savedBy: data.savedBy || "admin",
        contentPreview: (data.content || "").slice(0, 100),
      };
    });

    return Response.json({ versions });
  } catch (err) {
    console.error("GET kb versions error:", err);
    return Response.json({ error: "Failed to load versions" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { versionId } = await request.json();
    if (!versionId || typeof versionId !== "string") {
      return Response.json({ error: "versionId is required" }, { status: 400 });
    }

    const db = getDb();
    const doc = await db.collection("kb_versions").doc(versionId).get();
    if (!doc.exists) {
      return Response.json({ error: "Version not found" }, { status: 404 });
    }

    return Response.json({ content: doc.data()!.content || "" });
  } catch (err) {
    console.error("POST kb version error:", err);
    return Response.json({ error: "Failed to load version" }, { status: 500 });
  }
}
