import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getOpenAIClient } from "@/lib/chat/openai";
import { FieldValue } from "firebase-admin/firestore";

const BATCH_LIMIT = 15;
const STALE_MINUTES = 10;

const CLASSIFICATION_PROMPT = `Classify this customer support conversation. Assign one or more tags from this list ONLY:
lead, complaint, product question, treatment inquiry, certification, pricing, technical issue, compliment, other

A conversation can have multiple tags if it covers multiple topics. Return ONLY a valid JSON array of tag strings, e.g. ["product question", "pricing"].
Do not include tags that are not in the list above.`;

const VALID_TAGS = new Set([
  "lead", "complaint", "product question", "treatment inquiry",
  "certification", "pricing", "technical issue", "compliment", "other",
]);

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - STALE_MINUTES * 60 * 1000);

    // Find untagged conversations with enough messages
    const sessionsSnap = await db
      .collection("chat_sessions")
      .where("lastMessageAt", "<", cutoff)
      .orderBy("lastMessageAt", "desc")
      .limit(100)
      .get();

    const untagged = sessionsSnap.docs.filter((doc) => {
      const data = doc.data();
      const tags = data.tags;
      const messageCount = data.messageCount || 0;
      return messageCount >= 2 && (!tags || !Array.isArray(tags) || tags.length === 0);
    });

    const toClassify = untagged.slice(0, BATCH_LIMIT);
    let classified = 0;

    for (const sessionDoc of toClassify) {
      const sessionData = sessionDoc.data();
      const sessionId = sessionData.sessionId;

      // Load messages
      const messagesSnap = await db
        .collection("chat_messages")
        .where("sessionId", "==", sessionId)
        .orderBy("createdAt", "asc")
        .get();

      if (messagesSnap.empty) continue;

      const transcript = messagesSnap.docs
        .map((doc) => {
          const d = doc.data();
          const role = d.role === "assistant" ? "Assistant" : "User";
          return `${role}: ${d.content}`;
        })
        .join("\n");

      // Classify with GPT-4o-mini
      const openai = getOpenAIClient();
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0,
        max_tokens: 150,
        messages: [
          { role: "system", content: CLASSIFICATION_PROMPT },
          { role: "user", content: transcript },
        ],
      });

      const raw = completion.choices[0]?.message?.content?.trim() || "[]";

      let tags: string[];
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error("Not an array");
        tags = parsed.filter((t: unknown) => typeof t === "string" && VALID_TAGS.has(t));
      } catch {
        tags = ["other"];
      }

      if (tags.length === 0) tags = ["other"];

      await db.collection("chat_sessions").doc(sessionDoc.id).update({
        tags,
        taggedAt: FieldValue.serverTimestamp(),
      });

      classified++;
    }

    const remaining = Math.max(0, untagged.length - classified);
    console.log(`[classify-conversations] Classified ${classified}, remaining ${remaining}`);

    return Response.json({ classified, remaining });
  } catch (err) {
    console.error("[classify-conversations] Error:", err);
    return Response.json({ error: "Classification failed" }, { status: 500 });
  }
}
