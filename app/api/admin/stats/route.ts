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

    // Fetch all sessions
    const sessionsSnap = await db.collection("chat_sessions").get();
    const sessions = sessionsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Fetch all messages
    const messagesSnap = await db
      .collection("chat_messages")
      .orderBy("createdAt", "asc")
      .get();
    const messages = messagesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Total sessions
    const totalSessions = sessions.length;

    // Total messages
    const totalMessages = messages.length;

    // Unique IPs
    const uniqueIps = new Set(
      sessions.map((s: Record<string, unknown>) => s.ipAddress as string)
    ).size;

    // Answer rate
    const assistantMessages = messages.filter(
      (m: Record<string, unknown>) => m.role === "assistant"
    );
    const flaggedMessages = assistantMessages.filter(
      (m: Record<string, unknown>) => m.flagged === true
    );
    const answerRate =
      assistantMessages.length > 0
        ? ((assistantMessages.length - flaggedMessages.length) /
            assistantMessages.length) *
          100
        : 100;

    // Avg messages per session
    const avgMessagesPerSession =
      totalSessions > 0 ? totalMessages / totalSessions : 0;

    // Messages per day (last 30 days)
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const dailyVolume: Record<string, number> = {};
    for (const msg of messages) {
      const ts = (msg as Record<string, unknown>).createdAt as
        | { toMillis: () => number }
        | undefined;
      if (!ts || typeof ts.toMillis !== "function") continue;
      const millis = ts.toMillis();
      if (millis < thirtyDaysAgo) continue;
      const day = new Date(millis).toISOString().split("T")[0];
      dailyVolume[day] = (dailyVolume[day] || 0) + 1;
    }
    const chatVolumeOverTime = Object.entries(dailyVolume)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    // Flagged questions
    const flaggedQuestions: Array<{
      question: string;
      timestamp: string;
      sessionId: string;
      messageId: string;
      resolved: boolean;
    }> = [];
    for (const fm of flaggedMessages) {
      const fmData = fm as Record<string, unknown>;
      const fmSessionId = fmData.sessionId as string;

      // Find the last user message before this flagged assistant message in the same session
      const fmIndex = messages.indexOf(fm);
      let userMsg: Record<string, unknown> | undefined;
      for (let i = fmIndex - 1; i >= 0; i--) {
        const m = messages[i] as Record<string, unknown>;
        if (m.role === "user" && m.sessionId === fmSessionId) {
          userMsg = m;
          break;
        }
      }

      const ts = fmData.createdAt as
        | { toMillis: () => number }
        | undefined;
      flaggedQuestions.push({
        question: userMsg
          ? userMsg.content as string
          : "Unknown",
        timestamp: ts && typeof ts.toMillis === "function"
          ? new Date(ts.toMillis()).toISOString()
          : "Unknown",
        sessionId: fmSessionId || "Unknown",
        messageId: fmData.id as string,
        resolved: fmData.resolved === true,
      });
    }

    // Top question themes (first user message per session)
    const firstMessages: Record<string, number> = {};
    const seenSessions = new Set<string>();
    for (const msg of messages) {
      const msgData = msg as Record<string, unknown>;
      if (msgData.role !== "user") continue;
      const sid = msgData.sessionId as string;
      if (seenSessions.has(sid)) continue;
      seenSessions.add(sid);
      const content = (msgData.content as string).slice(0, 80);
      firstMessages[content] = (firstMessages[content] || 0) + 1;
    }
    const topThemes = Object.entries(firstMessages)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 20)
      .map(([question, count]) => ({ question, count }));

    // Token usage / cost
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    for (const msg of assistantMessages) {
      const tokens = (msg as Record<string, unknown>).tokensUsed as
        | { input: number; output: number }
        | undefined;
      if (tokens) {
        totalInputTokens += tokens.input || 0;
        totalOutputTokens += tokens.output || 0;
      }
    }
    const totalTokens = totalInputTokens + totalOutputTokens;
    // GPT-4o-mini pricing: $0.15/1M input, $0.60/1M output
    const estimatedCost =
      (totalInputTokens / 1_000_000) * 0.15 +
      (totalOutputTokens / 1_000_000) * 0.6;
    const avgCostPerSession =
      totalSessions > 0 ? estimatedCost / totalSessions : 0;

    // Geography
    const geoMap: Record<string, number> = {};
    for (const s of sessions) {
      const sData = s as Record<string, unknown>;
      const city = sData.userCity as string;
      const country = sData.userCountry as string;
      const key = `${city}, ${country}`;
      geoMap[key] = (geoMap[key] || 0) + 1;
    }
    const geography = Object.entries(geoMap)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 20)
      .map(([location, count]) => ({ location, count }));

    // Messages by hour
    const hourlyVolume: Record<number, number> = {};
    for (let i = 0; i < 24; i++) hourlyVolume[i] = 0;
    for (const msg of messages) {
      const ts = (msg as Record<string, unknown>).createdAt as
        | { toMillis: () => number }
        | undefined;
      if (!ts || typeof ts.toMillis !== "function") continue;
      const hour = new Date(ts.toMillis()).getHours();
      hourlyVolume[hour]++;
    }
    const messagesByHour = Object.entries(hourlyVolume).map(([hour, count]) => ({
      hour: `${hour}:00`,
      count,
    }));

    // Conversation depth
    const sessionMsgCounts: Record<string, number> = {};
    for (const msg of messages) {
      const sid = (msg as Record<string, unknown>).sessionId as string;
      sessionMsgCounts[sid] = (sessionMsgCounts[sid] || 0) + 1;
    }
    let depth1 = 0,
      depth2_3 = 0,
      depth4_5 = 0,
      depth6plus = 0;
    for (const count of Object.values(sessionMsgCounts)) {
      if (count <= 1) depth1++;
      else if (count <= 3) depth2_3++;
      else if (count <= 5) depth4_5++;
      else depth6plus++;
    }
    const conversationDepth = [
      { range: "1 msg", count: depth1 },
      { range: "2-3 msgs", count: depth2_3 },
      { range: "4-5 msgs", count: depth4_5 },
      { range: "6+ msgs", count: depth6plus },
    ];

    // Error logs (most recent 50)
    const errorLogsSnap = await db
      .collection("error_logs")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();
    const errorLogs = errorLogsSnap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as { toMillis: () => number } | undefined;
      return {
        id: d.id,
        error: data.error || "",
        stack: data.stack || "",
        endpoint: data.endpoint || "",
        sessionId: data.sessionId || null,
        createdAt: ts && typeof ts.toMillis === "function"
          ? new Date(ts.toMillis()).toISOString()
          : null,
        userMessage: data.userMessage || null,
        detail: data.detail || null,
      };
    });

    const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recentErrorCount = errorLogs.filter((e) =>
      e.createdAt && new Date(e.createdAt).getTime() > twentyFourHoursAgo
    ).length;

    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const errorsLastHour = errorLogs.filter((e) =>
      e.createdAt && new Date(e.createdAt).getTime() > oneHourAgo
    ).length;
    const errorAlert = errorsLastHour >= 5;

    // Satisfaction metrics
    let totalRated = 0;
    let positiveCount = 0;
    let negativeCount = 0;
    for (const s of sessions) {
      const sData = s as Record<string, unknown>;
      if (sData.rating === "positive") {
        totalRated++;
        positiveCount++;
      } else if (sData.rating === "negative") {
        totalRated++;
        negativeCount++;
      }
    }
    const satisfactionRate = totalRated > 0 ? (positiveCount / totalRated) * 100 : 0;

    // Active visitors (sessions with activity in the last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const activeVisitorsSnap = await db
      .collection("active_visitors")
      .where("lastActive", ">=", fiveMinutesAgo)
      .get();
    const activeVisitors = activeVisitorsSnap.size;

    // Chat config status
    const configDoc = await db.collection("config").doc("chat").get();
    const chatEnabled = configDoc.exists ? configDoc.data()?.enabled !== false : true;
    const toggledAtRaw = configDoc.exists ? configDoc.data()?.toggledAt : null;
    const chatToggledAt = toggledAtRaw && typeof toggledAtRaw.toMillis === "function"
      ? new Date(toggledAtRaw.toMillis()).toISOString()
      : null;

    return Response.json({
      totalSessions,
      totalMessages,
      answerRate,
      uniqueIps,
      avgMessagesPerSession,
      chatVolumeOverTime,
      flaggedQuestions,
      topThemes,
      qualityBreakdown: {
        answered: assistantMessages.length - flaggedMessages.length,
        flagged: flaggedMessages.length,
      },
      costTracker: {
        totalTokens,
        totalInputTokens,
        totalOutputTokens,
        estimatedCost,
        avgCostPerSession,
      },
      geography,
      messagesByHour,
      conversationDepth,
      chatEnabled,
      chatToggledAt,
      errorLogs,
      recentErrorCount,
      errorAlert,
      totalRated,
      positiveCount,
      negativeCount,
      satisfactionRate,
      activeVisitors,
    });
  } catch (err) {
    console.error("Admin stats error:", err);
    return Response.json(
      { error: "Failed to load stats" },
      { status: 500 }
    );
  }
}
