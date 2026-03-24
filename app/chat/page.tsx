"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import ChatSidebar from "./components/ChatSidebar";
import ChatMain from "./components/ChatMain";

interface ConversationEntry {
  sessionId: string;
  title: string;
  timestamp: number;
}

const CONVERSATIONS_COOKIE = "dmk_conversations";
const MAX_CONVERSATIONS = 10;

function getCookie(name: string): string | null {
  const match = document.cookie.match(
    new RegExp(
      "(?:^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)"
    )
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, days: number) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax`;
}

function getConversations(): ConversationEntry[] {
  const raw = getCookie(CONVERSATIONS_COOKIE);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveConversation(entry: ConversationEntry): void {
  let convos = getConversations();
  convos = convos.filter((c) => c.sessionId !== entry.sessionId);
  convos.unshift(entry);
  if (convos.length > MAX_CONVERSATIONS)
    convos = convos.slice(0, MAX_CONVERSATIONS);
  setCookie(CONVERSATIONS_COOKIE, JSON.stringify(convos), 30);
}

function ChatPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationEntry[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Load conversations from cookie on mount
  useEffect(() => {
    const convos = getConversations();
    setConversations(convos);

    const sessionFromUrl = searchParams.get("session");
    if (sessionFromUrl) {
      setActiveSessionId(sessionFromUrl);
    }
  }, [searchParams]);

  // Enrich conversation data from API and prune stale sessions
  useEffect(() => {
    const convos = getConversations();
    if (convos.length === 0) return;
    const ids = convos.map((c) => c.sessionId).join(",");
    fetch(`/api/chat/sessions?sessionIds=${encodeURIComponent(ids)}`)
      .then((res) => (res.ok ? res.json() : { sessions: [] }))
      .then((data) => {
        if (data.sessions) {
          const enriched = convos
            .map((c) => {
              const match = data.sessions.find(
                (s: { sessionId: string }) => s.sessionId === c.sessionId
              );
              if (!match || (match.messageCount || 0) < 2) return null;
              return {
                ...c,
                title: match.title || c.title,
                timestamp: match.lastMessageAt || c.timestamp,
              };
            })
            .filter((c): c is ConversationEntry => c !== null);
          setCookie(CONVERSATIONS_COOKIE, JSON.stringify(enriched), 30);
          setConversations(enriched);
        }
      })
      .catch(() => {
        /* silent */
      });
  }, []);

  const handleNewChat = useCallback(() => {
    setActiveSessionId(null);
    router.push("/chat");
    setSidebarOpen(false);
  }, [router]);

  const handleSelectConversation = useCallback(
    (sessionId: string) => {
      setActiveSessionId(sessionId);
      router.push(`/chat?session=${sessionId}`);
      setSidebarOpen(false);
    },
    [router]
  );

  const handleSessionCreated = useCallback(
    (sessionId: string, sessionTitle: string) => {
      setActiveSessionId(sessionId);
      router.push(`/chat?session=${sessionId}`);
      saveConversation({ sessionId, title: sessionTitle, timestamp: Date.now() });
      setConversations(getConversations());
    },
    [router]
  );

  const handleSessionReset = useCallback(() => {
    setActiveSessionId(null);
    router.push("/chat");
  }, [router]);

  return (
    <>
      <ChatSidebar
        conversations={conversations}
        activeSessionId={activeSessionId}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
      />
      <ChatMain
        sessionId={activeSessionId}
        onSessionCreated={handleSessionCreated}
        onSessionReset={handleSessionReset}
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
      />
    </>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center text-gray-500">
          Loading...
        </div>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
