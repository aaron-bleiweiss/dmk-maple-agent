import { getDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";

async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_token")?.value;
  return token === process.env.ADMIN_PASSWORD;
}

export async function POST() {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const snapshot = await db.collection("error_logs").get();

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    return Response.json({ success: true, deleted: snapshot.size });
  } catch (err) {
    console.error("Clear errors error:", err);
    return Response.json({ error: "Failed to clear errors" }, { status: 500 });
  }
}
