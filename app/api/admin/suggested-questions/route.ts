import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function GET(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("suggested-questions").get();

    if (doc.exists) {
      return Response.json({ questions: doc.data()?.questions || [] });
    }

    return Response.json({ questions: [] });
  } catch (err) {
    console.error("GET suggested-questions error:", err);
    return Response.json({ error: "Failed to load suggested questions" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { questions } = await request.json();
    if (!Array.isArray(questions) || questions.length > 4) {
      return Response.json({ error: "questions must be an array of max 4 items" }, { status: 400 });
    }

    const filtered = questions
      .filter((q: unknown) => typeof q === "string" && q.trim().length > 0)
      .map((q: string) => q.trim())
      .slice(0, 4);

    const db = getDb();
    await db.collection("config").doc("suggested-questions").set({ questions: filtered });

    return Response.json({ success: true, questions: filtered });
  } catch (err) {
    console.error("POST suggested-questions error:", err);
    return Response.json({ error: "Failed to save suggested questions" }, { status: 500 });
  }
}
