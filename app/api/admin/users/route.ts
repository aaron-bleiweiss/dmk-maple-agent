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
    const snap = await db
      .collection("admin_users")
      .orderBy("addedAt", "desc")
      .get();

    const users = snap.docs.map((doc) => {
      const data = doc.data();
      const ts = data.addedAt as { toMillis: () => number } | undefined;
      return {
        id: doc.id,
        email: data.email,
        role: data.role || "admin",
        addedBy: data.addedBy || "unknown",
        addedAt:
          ts && typeof ts.toMillis === "function"
            ? new Date(ts.toMillis()).toISOString()
            : null,
      };
    });

    return Response.json({ users });
  } catch (err) {
    console.error("GET admin users error:", err);
    return Response.json(
      { error: "Failed to load users" },
      { status: 500 }
    );
  }
}
