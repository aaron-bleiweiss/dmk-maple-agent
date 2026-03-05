import { NextRequest } from "next/server";
import { getDb, getAdminAuth } from "@/lib/firebase-admin";
import { verifyAdmin } from "@/lib/admin-auth";
import { FieldValue } from "firebase-admin/firestore";
import crypto from "crypto";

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
    const db = getDb();
    const auth = getAdminAuth();

    // Check if already in admin_users
    const existing = await db
      .collection("admin_users")
      .where("email", "==", normalizedEmail)
      .limit(1)
      .get();

    if (!existing.empty) {
      return Response.json(
        { error: "This email is already an admin" },
        { status: 409 }
      );
    }

    // Create Firebase Auth user (or find existing)
    const tempPassword = crypto.randomUUID();
    try {
      await auth.createUser({
        email: normalizedEmail,
        password: tempPassword,
      });
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string };
      if (firebaseErr.code !== "auth/email-already-exists") {
        throw err;
      }
      // User exists in Firebase Auth but not in admin_users — that's fine
    }

    // Add to admin_users collection
    await db.collection("admin_users").add({
      email: normalizedEmail,
      role: "admin",
      addedBy: admin.email,
      addedAt: FieldValue.serverTimestamp(),
    });

    // Generate password reset link
    const resetLink = await auth.generatePasswordResetLink(normalizedEmail);

    return Response.json({ success: true, resetLink });
  } catch (err) {
    console.error("Invite admin error:", err);
    return Response.json(
      { error: "Failed to invite admin" },
      { status: 500 }
    );
  }
}
