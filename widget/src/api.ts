export interface SSECallbacks {
  onMetadata: (data: { sessionId: string; conversationId: string }) => void;
  onDelta: (data: { text: string }) => void;
  onDone: () => void;
  onError: (data: { message: string; detail?: string }) => void;
}

async function fetchWithRetry(
  url: string,
  options: RequestInit
): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok || attempt === 1) return res;
      // First attempt failed with non-OK status — retry after 1s
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      clearTimeout(timeout);
      if (attempt === 1) throw err;
      // First attempt threw (network error or timeout) — retry after 1s
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // Unreachable, but satisfies TypeScript
  throw new Error("Request failed");
}

export async function sendMessage(
  apiBase: string,
  message: string,
  sessionId: string | null,
  callbacks: SSECallbacks
): Promise<void> {
  let response: Response;
  try {
    response = await fetchWithRetry(`${apiBase}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, sessionId }),
    });
  } catch (err) {
    const detail = err instanceof Error && err.name === "AbortError" ? "timeout" : "network";
    callbacks.onError({ message: "Something went wrong. Please try again.", detail });
    return;
  }

  if (response.status === 503) {
    callbacks.onError({ message: "Chat is temporarily unavailable", detail: "503" });
    return;
  }

  if (response.status === 429) {
    callbacks.onError({ message: "You've sent a lot of messages. Please wait a few minutes before trying again.", detail: "429" });
    return;
  }

  if (!response.ok) {
    let serverError = "";
    try { serverError = (await response.json()).error || ""; } catch {}
    callbacks.onError({ message: "Something went wrong. Please try again.", detail: `${response.status}${serverError ? `: ${serverError}` : ""}` });
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    callbacks.onError({ message: "Something went wrong. Please try again.", detail: "no-stream" });
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    let eventType = "";
    for (const line of lines) {
      if (line.startsWith("event: ")) {
        eventType = line.slice(7).trim();
      } else if (line.startsWith("data: ")) {
        const data = line.slice(6);
        try {
          const parsed = JSON.parse(data);
          switch (eventType) {
            case "metadata":
              callbacks.onMetadata(parsed);
              break;
            case "delta":
              callbacks.onDelta(parsed);
              break;
            case "done":
              callbacks.onDone();
              break;
            case "error":
              callbacks.onError(parsed);
              break;
          }
        } catch {
          // ignore malformed JSON
        }
        eventType = "";
      }
    }
  }
}

export async function loadHistory(
  apiBase: string,
  sessionId: string
): Promise<{ session: unknown; messages: Array<{ role: string; content: string }> }> {
  try {
    const response = await fetchWithRetry(
      `${apiBase}/api/chat/history?sessionId=${encodeURIComponent(sessionId)}`,
      {}
    );
    if (!response.ok) return { session: null, messages: [] };
    return response.json();
  } catch {
    return { session: null, messages: [] };
  }
}

export async function loadSessions(
  apiBase: string,
  sessionIds: string[]
): Promise<
  Array<{
    sessionId: string;
    title: string;
    lastMessageAt: number | null;
    messageCount: number;
  }>
> {
  if (sessionIds.length === 0) return [];
  try {
    const response = await fetchWithRetry(
      `${apiBase}/api/chat/sessions?sessionIds=${encodeURIComponent(sessionIds.join(","))}`,
      {}
    );
    if (!response.ok) return [];
    const data = await response.json();
    return data.sessions || [];
  } catch {
    return [];
  }
}
