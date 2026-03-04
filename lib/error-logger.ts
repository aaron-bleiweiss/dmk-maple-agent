import { getDb } from "./firebase-admin";
import { FieldValue } from "firebase-admin/firestore";

export async function logError(
  error: unknown,
  endpoint: string,
  sessionId?: string
): Promise<void> {
  try {
    const db = getDb();
    const err = error instanceof Error ? error : new Error(String(error));
    await db.collection("error_logs").add({
      error: err.message,
      stack: err.stack || "",
      endpoint,
      sessionId: sessionId || null,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (logErr) {
    console.error("Failed to log error to Firestore:", logErr);
    console.error("Original error:", error);
  }
}
