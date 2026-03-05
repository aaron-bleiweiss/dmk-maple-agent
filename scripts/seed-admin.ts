import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npx ts-node scripts/seed-admin.ts <email>");
    process.exit(1);
  }

  const normalizedEmail = email.toLowerCase().trim();

  const serviceAccount = JSON.parse(
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "{}"
  );
  const app = initializeApp({ credential: cert(serviceAccount) });
  const db = getFirestore(app);
  const auth = getAuth(app);

  // Create or find Firebase Auth user
  let uid: string;
  try {
    const existing = await auth.getUserByEmail(normalizedEmail);
    uid = existing.uid;
    console.log(`Firebase Auth user already exists: ${uid}`);
  } catch {
    const created = await auth.createUser({
      email: normalizedEmail,
      password: crypto.randomUUID(),
    });
    uid = created.uid;
    console.log(`Created Firebase Auth user: ${uid}`);
  }

  // Add to admin_users collection
  const snap = await db
    .collection("admin_users")
    .where("email", "==", normalizedEmail)
    .limit(1)
    .get();

  if (!snap.empty) {
    console.log("User already in admin_users collection.");
  } else {
    await db.collection("admin_users").add({
      email: normalizedEmail,
      role: "admin",
      addedBy: "seed-script",
      addedAt: FieldValue.serverTimestamp(),
    });
    console.log("Added to admin_users collection.");
  }

  // Generate password reset link
  const link = await auth.generatePasswordResetLink(normalizedEmail);
  console.log(`\nPassword reset link:\n${link}\n`);
  console.log("Share this link with the admin to set their password.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
