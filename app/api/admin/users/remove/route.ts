import { NextRequest } from "next/server";
import { getDb, getAdminAuth } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { email } = await request.json();
    if (!email || typeof email !== "string") {
      return Response.json({ error: "Email is required" }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Prevent self-removal
    if (normalizedEmail === admin.email) {
      return Response.json(
        { error: "You cannot remove yourself" },
        { status: 400 }
      );
    }

    const db = getDb();
    const auth = getAdminAuth();

    // Delete from admin_users collection
    const snap = await db
      .collection("admin_users")
      .where("email", "==", normalizedEmail)
      .limit(1)
      .get();

    if (snap.empty) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    await snap.docs[0].ref.delete();

    // Delete Firebase Auth user
    try {
      const firebaseUser = await auth.getUserByEmail(normalizedEmail);
      await auth.deleteUser(firebaseUser.uid);
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string };
      if (firebaseErr.code !== "auth/user-not-found") {
        console.error("Failed to delete Firebase Auth user:", err);
      }
    }

    return Response.json({ success: true });
  } catch (err) {
    console.error("Remove admin error:", err);
    return Response.json(
      { error: "Failed to remove admin" },
      { status: 500 }
    );
  }
}
