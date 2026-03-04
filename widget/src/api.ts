export interface SSECallbacks {
  onMetadata: (data: { sessionId: string; conversationId: string }) => void;
  onDelta: (data: { text: string }) => void;
  onDone: () => void;
  onError: (data: { message: string }) => void;
}

export async function sendMessage(
  apiBase: string,
  message: string,
  sessionId: string | null,
  callbacks: SSECallbacks
): Promise<void> {
  const response = await fetch(`${apiBase}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, sessionId }),
  });

  if (response.status === 503) {
    callbacks.onError({ message: "Chat is temporarily unavailable" });
    return;
  }

  if (!response.ok) {
    callbacks.onError({ message: "Something went wrong. Please try again." });
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    callbacks.onError({ message: "Something went wrong. Please try again." });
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
  const response = await fetch(
    `${apiBase}/api/chat/history?sessionId=${encodeURIComponent(sessionId)}`
  );
  if (!response.ok) {
    return { session: null, messages: [] };
  }
  return response.json();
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
  const response = await fetch(
    `${apiBase}/api/chat/sessions?sessionIds=${encodeURIComponent(sessionIds.join(","))}`
  );
  if (!response.ok) return [];
  const data = await response.json();
  return data.sessions || [];
}
