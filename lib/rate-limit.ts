import { getDb } from "./firebase-admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

const MAX_MESSAGES_PER_HOUR = 40;

export async function checkRateLimit(
  ipAddress: string
): Promise<{ allowed: boolean; remaining: number }> {
  // Skip rate limiting in development
  if (process.env.NODE_ENV === "development") {
    return { allowed: true, remaining: MAX_MESSAGES_PER_HOUR };
  }

  const db = getDb();
  const ref = db.collection("rate_limits").doc(ipAddress);

  const result = await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const now = Date.now();
    const oneHourMs = 60 * 60 * 1000;

    if (!doc.exists) {
      tx.set(ref, {
        count: 1,
        windowStart: Timestamp.fromMillis(now),
      });
      return { allowed: true, remaining: MAX_MESSAGES_PER_HOUR - 1 };
    }

    const data = doc.data()!;
    const windowStart = (data.windowStart as Timestamp).toMillis();

    if (now - windowStart > oneHourMs) {
      tx.update(ref, {
        count: 1,
        windowStart: Timestamp.fromMillis(now),
      });
      return { allowed: true, remaining: MAX_MESSAGES_PER_HOUR - 1 };
    }

    const currentCount = data.count as number;
    if (currentCount >= MAX_MESSAGES_PER_HOUR) {
      return { allowed: false, remaining: 0 };
    }

    tx.update(ref, {
      count: FieldValue.increment(1),
    });
    return {
      allowed: true,
      remaining: MAX_MESSAGES_PER_HOUR - currentCount - 1,
    };
  });

  return result;
}
