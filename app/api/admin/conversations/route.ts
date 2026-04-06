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
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "20")));
    const search = url.searchParams.get("search")?.trim() || "";
    const tagFilter = url.searchParams.get("tag")?.trim() || "";
    const ratingFilter = url.searchParams.get("rating")?.trim() || "";

    // Fetch all sessions sorted by lastMessageAt desc
    const sessionsSnap = await db
      .collection("chat_sessions")
      .orderBy("lastMessageAt", "desc")
      .get();

    let sessions = sessionsSnap.docs.map((doc) => {
      const data = doc.data();
      const lastMessageAt = data.lastMessageAt as { toMillis: () => number } | undefined;
      return {
        id: doc.id,
        sessionId: data.sessionId || "",
        title: data.title || "Untitled",
        messageCount: data.messageCount || 0,
        lastMessageAt: lastMessageAt && typeof lastMessageAt.toMillis === "function"
          ? new Date(lastMessageAt.toMillis()).toISOString()
          : null,
        userCity: data.userCity || "",
        userCountry: data.userCountry || "",
        tags: Array.isArray(data.tags) ? data.tags as string[] : [] as string[],
        rating: (data.rating as string) || null,
      };
    });

    // Filter by search (title + message content)
    if (search) {
      const lower = search.toLowerCase();

      // Find sessions matching by title
      const titleMatchIds = new Set(
        sessions
          .filter((s) => s.title.toLowerCase().includes(lower))
          .map((s) => s.sessionId)
      );

      // Also search message content for matching sessions
      const messagesSnap = await db.collection("chat_messages").get();
      const contentMatchIds = new Set<string>();
      messagesSnap.docs.forEach((doc) => {
        const data = doc.data();
        if (
          data.content &&
          typeof data.content === "string" &&
          data.content.toLowerCase().includes(lower)
        ) {
          contentMatchIds.add(data.sessionId);
        }
      });

      sessions = sessions.filter(
        (s) => titleMatchIds.has(s.sessionId) || contentMatchIds.has(s.sessionId)
      );
    }

    // Filter by tag
    if (tagFilter) {
      sessions = sessions.filter((s) =>
        s.tags.includes(tagFilter)
      );
    }

    // Filter by rating
    if (ratingFilter) {
      if (ratingFilter === "unrated") {
        sessions = sessions.filter((s) => !s.rating);
      } else {
        sessions = sessions.filter((s) => s.rating === ratingFilter);
      }
    }

    const total = sessions.length;
    const totalPages = Math.ceil(total / limit);
    const offset = (page - 1) * limit;
    const paginated = sessions.slice(offset, offset + limit);

    return Response.json({
      sessions: paginated,
      total,
      page,
      totalPages,
    });
  } catch (err) {
    console.error("Admin conversations error:", err);
    return Response.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}
