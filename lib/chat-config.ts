import { getDb } from "@/lib/firebase-admin";

let cached: { enabled: boolean; fetchedAt: number } | null = null;
const TTL = 30_000; // 30 seconds

export async function isChatEnabled(): Promise<boolean> {
  // Hard override from env var
  if (process.env.CHAT_ENABLED === "false") return false;

  if (cached && Date.now() - cached.fetchedAt < TTL) return cached.enabled;

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("chat").get();
    const enabled = doc.exists ? doc.data()?.enabled !== false : true;
    cached = { enabled, fetchedAt: Date.now() };
    return enabled;
  } catch {
    // If Firestore fails, fall back to env var / default enabled
    return process.env.CHAT_ENABLED !== "false";
  }
}

export function invalidateChatConfigCache(): void {
  cached = null;
}
