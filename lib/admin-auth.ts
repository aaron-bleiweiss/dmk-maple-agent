import { NextRequest } from "next/server";
import { getAdminAuth, getDb } from "./firebase-admin";

interface AdminUser {
  email: string;
  role: string;
}

export async function verifyAdmin(
  request: NextRequest
): Promise<AdminUser | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const idToken = authHeader.slice(7);
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    const email = decoded.email?.toLowerCase();
    if (!email) return null;

    const db = getDb();
    const snap = await db
      .collection("admin_users")
      .where("email", "==", email)
      .limit(1)
      .get();

    if (snap.empty) return null;

    const userData = snap.docs[0].data();
    return { email, role: userData.role || "admin" };
  } catch {
    return null;
  }
}
