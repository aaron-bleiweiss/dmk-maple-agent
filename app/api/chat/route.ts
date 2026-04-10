import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { getDb } from "@/lib/firebase-admin";
import { getOpenAIClient, SYSTEM_INSTRUCTIONS, MODEL, VECTOR_STORE_ID } from "@/lib/chat/openai";
import { logError } from "@/lib/error-logger";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";
import { checkRateLimit } from "@/lib/rate-limit";
import { isChatEnabled } from "@/lib/chat-config";
import { ChatRequestBody } from "@/lib/chat/types";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

export const runtime = "nodejs";

export async function OPTIONS(request: NextRequest) {
  const corsResponse = handleCorsOptions(request);
  if (corsResponse) return corsResponse;
  return new Response(null, { status: 204 });
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const corsHeaders = getCorsHeaders(request);
  if (!corsHeaders["Access-Control-Allow-Origin"]) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }

  // Kill switch — checks env var + Firestore config/chat doc
  if (!(await isChatEnabled())) {
    return Response.json(
      { error: "Chat is temporarily unavailable" },
      { status: 503, headers: corsHeaders }
    );
  }

  // Get IP from Vercel headers
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  // Rate limiting
  try {
    const { allowed } = await checkRateLimit(ip);
    if (!allowed) {
      return Response.json(
        { error: "Rate limit exceeded. Please try again later." },
        { status: 429, headers: corsHeaders }
      );
    }
  } catch (err) {
    await logError(err, "POST /api/chat - rate limit check");
  }
  console.log("[Chat API] Rate limit check:", Date.now() - startTime, "ms");

  // Parse request body
  let body: ChatRequestBody;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid request body" },
      { status: 400, headers: corsHeaders }
    );
  }

  const { message, sessionId: incomingSessionId } = body;
  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return Response.json(
      { error: "Message is required" },
      { status: 400, headers: corsHeaders }
    );
  }

  const db = getDb();
  const openai = getOpenAIClient();
  const sessionId = incomingSessionId || uuidv4();
  let conversationId = "";
  let previousResponseId: string | null = null;

  // Geo info from Vercel headers
  const userCity = request.headers.get("x-vercel-ip-city") || "unknown";
  const userRegion = request.headers.get("x-vercel-ip-region") || "unknown";
  const userCountry = request.headers.get("x-vercel-ip-country") || "unknown";

  try {
    // Look up or create session
    const sessionsRef = db.collection("chat_sessions");
    const sessionQuery = await sessionsRef
      .where("sessionId", "==", sessionId)
      .limit(1)
      .get();

    if (!sessionQuery.empty) {
      const sessionDoc = sessionQuery.docs[0];
      conversationId = sessionDoc.id;
      previousResponseId = sessionDoc.data().openaiResponseId || null;
    } else {
      const sessionDoc = await sessionsRef.add({
        sessionId,
        ipAddress: ip,
        userCity,
        userRegion,
        userCountry,
        openaiResponseId: "",
        title: message.slice(0, 60),
        messageCount: 0,
        createdAt: FieldValue.serverTimestamp(),
        lastMessageAt: FieldValue.serverTimestamp(),
      });
      conversationId = sessionDoc.id;
    }
    console.log("[Chat API] Session resolved:", Date.now() - startTime, "ms");

    // Track active visitor (fire-and-forget)
    db.collection("active_visitors").doc(sessionId).set({
      lastActive: FieldValue.serverTimestamp(),
      sessionId,
    }).catch(() => {});

    // Save user message
    await db.collection("chat_messages").add({
      sessionId,
      conversationId,
      role: "user",
      content: message,
      flagged: false,
      createdAt: FieldValue.serverTimestamp(),
    });
    console.log("[Chat API] Message saved:", Date.now() - startTime, "ms");

    // Build tools array
    const tools: Array<{ type: "file_search"; vector_store_ids: string[] }> = [];
    if (VECTOR_STORE_ID) {
      tools.push({
        type: "file_search",
        vector_store_ids: [VECTOR_STORE_ID],
      });
    }

    // Call OpenAI Responses API with streaming
    type StreamType = AsyncIterable<{ type: string; delta?: string; response?: { id?: string; usage?: { input_tokens?: number; output_tokens?: number } } }>;

    const callOpenAI = async (withPreviousResponseId: string | null): Promise<StreamType> => {
      const params: Record<string, unknown> = {
        model: MODEL,
        instructions: SYSTEM_INSTRUCTIONS,
        input: message,
        stream: true,
        store: true,
        temperature: 0,
      };

      if (tools.length > 0) {
        params.tools = tools;
      }

      if (withPreviousResponseId) {
        params.previous_response_id = withPreviousResponseId;
      }

      return openai.responses.create(params as Parameters<typeof openai.responses.create>[0]) as unknown as StreamType;
    };

    console.log("[Chat API] OpenAI request starting:", Date.now() - startTime, "ms");
    console.log("[Chat API] OpenAI request params:", {
      model: MODEL,
      hasTools: tools.length > 0,
      previousResponseId,
      messageLength: message.length,
    });
    let stream: StreamType;
    try {
      stream = await callOpenAI(previousResponseId);
    } catch (err: unknown) {
      console.error("[Chat API] OpenAI call failed:", err);
      // If previous_response_id expired, retry without it
      const errMsg = err instanceof Error ? err.message : String(err);
      if (previousResponseId && errMsg.includes("previous_response_id")) {
        console.log("[Chat API] Retrying without previous_response_id");
        try {
          stream = await callOpenAI(null);
        } catch (retryErr: unknown) {
          console.error("[Chat API] OpenAI retry also failed:", retryErr);
          throw retryErr;
        }
      } else {
        throw err;
      }
    }

    // SSE streaming response
    const encoder = new TextEncoder();
    let fullText = "";
    let responseId = "";
    let inputTokens = 0;
    let outputTokens = 0;
    let firstChunkLogged = false;

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          // Send metadata event first
          controller.enqueue(
            encoder.encode(
              `event: metadata\ndata: ${JSON.stringify({ sessionId, conversationId })}\n\n`
            )
          );

          for await (const event of stream) {
            if (event.type === "response.output_text.delta") {
              if (!firstChunkLogged) {
                console.log("[Chat API] First chunk received:", Date.now() - startTime, "ms");
                firstChunkLogged = true;
              }
              const delta = event.delta || "";
              fullText += delta;
              controller.enqueue(
                encoder.encode(
                  `event: delta\ndata: ${JSON.stringify({ text: delta })}\n\n`
                )
              );
            } else {
              // Log every non-delta event so we can see the full shape of what OpenAI returns.
              // (Deltas are skipped to avoid one log line per token.)
              console.log("[Chat API] OpenAI event:", event.type, JSON.stringify(event));
              if (event.type === "response.completed") {
                const response = event.response;
                if (response) {
                  responseId = response.id || "";
                  inputTokens = response.usage?.input_tokens || 0;
                  outputTokens = response.usage?.output_tokens || 0;
                }
              }
            }
          }

          controller.enqueue(encoder.encode(`event: done\ndata: {}\n\n`));
          controller.close();

          // Post-stream processing (fire-and-forget — user already has their answer)
          const responseTimeMs = Date.now() - startTime;
          const totalTokens = inputTokens + outputTokens;
          console.log("[Chat API] Stream completed:", responseTimeMs, "ms | Tokens: in=" + inputTokens + " out=" + outputTokens + " total=" + totalTokens);
          const flagged = fullText.includes("[NO_ANSWER]");
          const cleanedText = fullText.replace("[NO_ANSWER]", "").trim();

          // Save assistant message + update session (non-blocking)
          Promise.all([
            db.collection("chat_messages").add({
              sessionId,
              conversationId,
              role: "assistant",
              content: cleanedText,
              flagged,
              responseTimeMs,
              tokensUsed: {
                input: inputTokens,
                output: outputTokens,
                total: inputTokens + outputTokens,
              },
              createdAt: FieldValue.serverTimestamp(),
            }),
            db
              .collection("chat_sessions")
              .doc(conversationId)
              .update({
                lastMessageAt: FieldValue.serverTimestamp(),
                messageCount: FieldValue.increment(2),
                openaiResponseId: responseId,
              }),
          ]).catch((err) => {
            console.error("[Chat API] Post-stream save failed:", err instanceof Error ? err.message : err);
          });
        } catch (err) {
          // Stream-level error (OpenAI stream failure, etc.)
          console.error("[Chat API] Stream processing error:", err);
          try {
            controller.enqueue(
              encoder.encode(
                `event: error\ndata: ${JSON.stringify({ message: "An error occurred while processing your request." })}\n\n`
              )
            );
            controller.close();
          } catch {
            // Controller may already be closed
          }
          await logError(err, "POST /api/chat - stream processing", sessionId);
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        ...corsHeaders,
      },
    });
  } catch (err) {
    console.error("[Chat API] Top-level error:", err);
    await logError(err, "POST /api/chat", sessionId);
    return Response.json(
      { error: "An internal error occurred." },
      { status: 500, headers: corsHeaders }
    );
  }
}
