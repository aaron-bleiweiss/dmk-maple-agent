"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { linkify } from "@/lib/format-utils";

const CHOICES_RE = /\[CHOICES:\s*(.+?)\]/;

function parseChoices(content: string): { text: string; choices: string[] } | null {
  const match = content.match(CHOICES_RE);
  if (!match) return null;
  return {
    text: content.replace(CHOICES_RE, "").trimEnd(),
    choices: match[1].split("|").map((c) => c.trim()).filter(Boolean),
  };
}

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatMainProps {
  sessionId: string | null;
  onSessionCreated: (sessionId: string, title: string) => void;
  onSessionReset?: () => void;
  onToggleSidebar: () => void;
}

const DEFAULT_QUESTIONS = [
  "What products does DMK offer?",
  "How can I contact support?",
  "Tell me about your services",
];

export default function ChatMain({
  sessionId,
  onSessionCreated,
  onSessionReset,
  onToggleSidebar,
}: ChatMainProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [chatDisabled, setChatDisabled] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(DEFAULT_QUESTIONS);
  const [assistantCount, setAssistantCount] = useState(0);
  const [hasRated, setHasRated] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [ratingThanks, setRatingThanks] = useState(false);
  const [activeChoiceIndex, setActiveChoiceIndex] = useState<number | null>(null);

  // Business hours state
  const [outsideHours, setOutsideHours] = useState(false);
  const [afterHoursMessage, setAfterHoursMessage] = useState<string | null>(null);

  // Announcement state
  const [announcement, setAnnouncement] = useState<{ text: string; style: string } | null>(null);
  const [annDismissed, setAnnDismissed] = useState(() =>
    typeof document !== "undefined" && document.cookie.includes("dmk_announcement_dismissed=true")
  );

  // Lead capture state
  const [showLeadCapture, setShowLeadCapture] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [leadEmail, setLeadEmail] = useState("");
  const [leadName, setLeadName] = useState("");
  const [leadMessage, setLeadMessage] = useState("");

  // Handoff state
  const [showHandoff, setShowHandoff] = useState(false);
  const [handoffName, setHandoffName] = useState("");
  const [handoffEmail, setHandoffEmail] = useState("");
  const [handoffMessage, setHandoffMessage] = useState("");
  const [handoffSubmitted, setHandoffSubmitted] = useState(false);
  const [handoffSubmitting, setHandoffSubmitting] = useState(false);

  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const userScrolledUp = useRef(false);
  const activeSessionRef = useRef(sessionId);

  // Check chat enabled status
  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (data.status === "disabled") setChatDisabled(true);
      })
      .catch(() => {});
  }, []);

  // Fetch suggested questions
  useEffect(() => {
    fetch("/api/chat/suggested-questions")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.questions?.length > 0) setSuggestedQuestions(data.questions);
      })
      .catch(() => {});
  }, []);

  // Fetch business hours
  useEffect(() => {
    fetch("/api/chat/business-hours")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.enabled && !data.isOpen) {
          setOutsideHours(true);
          setAfterHoursMessage(data.message || null);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch announcement
  useEffect(() => {
    fetch("/api/chat/announcement")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.enabled && data.text) {
          setAnnouncement({ text: data.text, style: data.style || "info" });
        }
      })
      .catch(() => {});
  }, []);

  // Track active session
  useEffect(() => {
    activeSessionRef.current = sessionId;
  }, [sessionId]);

  // Load history when sessionId changes
  useEffect(() => {
    setMessages([]);
    setStreamingText("");
    setLoaded(false);
    if (!sessionId) {
      setLoaded(true);
      return;
    }
    fetch(`/api/chat/history?sessionId=${encodeURIComponent(sessionId)}`)
      .then((res) => (res.ok ? res.json() : { messages: [] }))
      .then((data) => {
        if (activeSessionRef.current === sessionId) {
          setMessages(
            (data.messages || []).map(
              (m: { role: string; content: string }) => ({
                role: m.role as "user" | "assistant",
                content: m.content,
              })
            )
          );
          setLoaded(true);
        }
      })
      .catch(() => setLoaded(true));
  }, [sessionId]);

  // Auto-focus textarea on load and session changes
  useEffect(() => {
    if (loaded) {
      textareaRef.current?.focus();
    }
  }, [loaded, sessionId]);

  // Auto-scroll
  const scrollToBottom = useCallback((force = false) => {
    if (!messagesRef.current) return;
    if (force || !userScrolledUp.current) {
      messagesRef.current.scrollTo({
        top: messagesRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingText, scrollToBottom]);

  const handleScroll = useCallback(() => {
    if (!messagesRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = messagesRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 60;
    userScrolledUp.current = !isNearBottom;
    setShowScrollBtn(!isNearBottom);
  }, []);

  // Send message
  const handleSend = useCallback(
    async (text?: string) => {
      const msg = (text || input).trim();
      if (!msg || isSending) return;
      setInput("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      setIsSending(true);
      setIsStreaming(true);

      const userMsg: Message = { role: "user", content: msg };
      setMessages((prev) => [...prev, userMsg]);
      setStreamingText("");

      let currentSessionId = sessionId;
      let firstChunk = true;
      let accumulated = "";

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: msg, sessionId: currentSessionId }),
        });

        if (response.status === 429) {
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content: "You've sent a lot of messages. Please wait a few minutes before trying again.",
            },
          ]);
          setStreamingText("");
          setIsStreaming(false);
          setIsSending(false);
          return;
        }

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No reader");

        const decoder = new TextDecoder();
        let buffer = "";
        let eventType = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              try {
                const parsed = JSON.parse(line.slice(6));
                if (eventType === "metadata") {
                  currentSessionId = parsed.sessionId;
                  if (!sessionId) {
                    onSessionCreated(parsed.sessionId, msg.slice(0, 60));
                  }
                } else if (eventType === "delta") {
                  if (firstChunk) firstChunk = false;
                  accumulated += parsed.text;
                  setStreamingText(accumulated);
                }
              } catch {
                /* skip */
              }
              eventType = "";
            }
          }
        }

        // Finalize: move streaming text to messages
        if (accumulated) {
          setMessages((prev) => {
            const newMessages = [
              ...prev,
              { role: "assistant" as const, content: accumulated },
            ];
            if (CHOICES_RE.test(accumulated)) {
              setActiveChoiceIndex(newMessages.length - 1);
            }
            return newMessages;
          });
          setAssistantCount((c) => {
            const next = c + 1;
            if (next === 2 && !hasRated) setShowRating(true);
            return next;
          });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        const errStack = err instanceof Error ? err.stack || "" : "";
        console.error("[DMK Chat] Send error:", errMsg);
        fetch("/api/chat/client-error", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ error: errMsg, stack: errStack, sessionId, source: "full-page", userMessage: msg }),
        }).catch(() => {});
        // Preserve session in history, then start fresh
        onSessionReset?.();
      }

      setStreamingText("");
      setIsStreaming(false);
      setIsSending(false);
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
    },
    [input, isSending, sessionId, onSessionCreated, onSessionReset, hasRated]
  );

  async function handleRate(rating: "positive" | "negative") {
    setHasRated(true);
    setShowRating(false);
    setRatingThanks(true);
    setTimeout(() => {
      setRatingThanks(false);
      // Show lead capture after rating
      if (!leadSubmitted) setShowLeadCapture(true);
    }, 3000);
    try {
      await fetch("/api/chat/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, rating }),
      });
    } catch {
      // silently fail
    }
  }

  async function handleLeadSubmit() {
    if (!leadEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail)) return;
    setLeadSubmitted(true);
    setShowLeadCapture(false);
    try {
      await fetch("/api/chat/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: leadEmail, name: leadName, message: leadMessage, sessionId, source: "full-page" }),
      });
    } catch { /* silently fail */ }
  }

  async function handleHandoffSubmit() {
    if (!handoffName.trim() || !handoffEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(handoffEmail)) return;
    setHandoffSubmitting(true);
    try {
      await fetch("/api/chat/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: handoffName, email: handoffEmail, message: handoffMessage, sessionId, source: "full-page" }),
      });
      setHandoffSubmitted(true);
      setTimeout(() => setShowHandoff(false), 5000);
    } catch { /* silently fail */ }
    finally { setHandoffSubmitting(false); }
  }

  // Textarea auto-resize
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(e.target.value);
      const ta = e.target;
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 76) + "px";
    },
    []
  );

  // Key handler
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const isWelcomeState = loaded && messages.length === 0 && !sessionId;

  const annBgClass = announcement?.style === "warning"
    ? "bg-yellow-50 text-yellow-800 border-yellow-200"
    : announcement?.style === "success"
    ? "bg-green-50 text-green-800 border-green-200"
    : "bg-blue-50 text-blue-800 border-blue-200";

  return (
    <main className="flex-1 flex flex-col min-w-0">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 md:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="text-gray-500 hover:text-[#1a1a1a]"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-6 h-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
          <span className="text-sm font-medium text-[#1a1a1a]">DMK Chat</span>
          {outsideHours && (
            <span className="text-[10px] text-gray-300">Outside business hours</span>
          )}
        </div>
      </div>

      {/* Desktop header */}
      {outsideHours && (
        <div className="hidden md:flex items-center px-8 py-2">
          <span className="text-[11px] text-gray-300">Outside business hours</span>
        </div>
      )}

      {/* Announcement banner */}
      {announcement && !annDismissed && (
        <div className={`flex items-center justify-between px-4 md:px-8 py-2.5 text-sm border-b ${annBgClass}`}>
          <span>{announcement.text}</span>
          <button
            onClick={() => {
              setAnnDismissed(true);
              document.cookie = "dmk_announcement_dismissed=true;path=/;SameSite=Lax";
            }}
            className="ml-3 opacity-60 hover:opacity-100 text-lg leading-none"
          >
            &times;
          </button>
        </div>
      )}

      {/* Messages area */}
      <div
        ref={messagesRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 md:px-8 py-6"
      >
        <div className="max-w-3xl mx-auto space-y-4">
          {chatDisabled && (
            <div className="flex flex-col items-center justify-center py-20">
              <p className="text-gray-400 text-lg">
                Chat is temporarily unavailable. Please check back later.
              </p>
            </div>
          )}

          {!chatDisabled && isWelcomeState && (
            <div className="flex flex-col items-center justify-center py-20">
              {afterHoursMessage ? (
                <div className="max-w-md mx-auto text-center mb-8 px-5 py-4 bg-[#f0f7f5] border border-[#275B4E]/20 rounded-xl">
                  <p className="text-sm text-gray-500 mb-1">{afterHoursMessage}</p>
                  <p className="text-sm text-gray-400">You can still chat with our AI assistant below.</p>
                </div>
              ) : (
                <>
                  <h2 className="text-2xl font-semibold text-[#1a1a1a] mb-2">
                    Hi! How can we help you today?
                  </h2>
                  <p className="text-gray-500 mb-8">
                    Ask us anything about DMK.
                  </p>
                </>
              )}
              <div className="flex flex-wrap gap-3 justify-center">
                {suggestedQuestions.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(q)}
                    className="px-4 py-2 rounded-full border border-[#275B4E] text-[#275B4E] text-sm hover:bg-[#275B4E] hover:text-white transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => {
            const parsed = msg.role === "assistant" ? parseChoices(msg.content) : null;
            const displayContent = parsed ? parsed.text : msg.content;
            return (
              <div key={i}>
                <div
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "user" ? (
                    <div className="max-w-[80%] rounded-2xl rounded-br-sm px-4 py-3 bg-[#275B4E] text-white whitespace-pre-wrap text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="max-w-[80%] text-sm leading-relaxed text-[#1a1a1a]">
                      {linkify(displayContent)}
                    </div>
                  )}
                </div>
                {parsed && activeChoiceIndex === i && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {parsed.choices.map((choice, ci) => (
                      <button
                        key={ci}
                        onClick={() => {
                          setActiveChoiceIndex(null);
                          handleSend(choice);
                        }}
                        className="px-4 py-2 rounded-full border border-[#275B4E] text-[#275B4E] text-sm hover:bg-[#275B4E] hover:text-white transition"
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Streaming response */}
          {isStreaming && streamingText && (
            <div className="flex justify-start">
              <div className="max-w-[80%] text-sm leading-relaxed text-[#1a1a1a]">
                {linkify(streamingText)}
              </div>
            </div>
          )}

          {/* Typing indicator */}
          {isStreaming && !streamingText && (
            <div className="flex justify-start">
              <div className="bg-[#f0f0f0] rounded-2xl rounded-bl-sm px-4 py-3 flex gap-1 items-center">
                <div className="w-2 h-2 bg-[#999] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <div className="w-2 h-2 bg-[#999] rounded-full animate-bounce" style={{ animationDelay: "200ms" }} />
                <div className="w-2 h-2 bg-[#999] rounded-full animate-bounce" style={{ animationDelay: "400ms" }} />
              </div>
            </div>
          )}

          {/* Rating prompt */}
          {showRating && !hasRated && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs text-gray-400">Was this helpful?</span>
                <button
                  onClick={() => handleRate("positive")}
                  className="text-gray-400 hover:text-green-500 transition p-1"
                  title="Thumbs up"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
                </button>
                <button
                  onClick={() => handleRate("negative")}
                  className="text-gray-400 hover:text-red-500 transition p-1"
                  title="Thumbs down"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/></svg>
                </button>
              </div>
            </div>
          )}
          {ratingThanks && (
            <div className="flex justify-start mt-1">
              <span className="text-xs text-gray-400">Thanks for your feedback!</span>
            </div>
          )}

          {/* Lead capture */}
          {showLeadCapture && !leadSubmitted && (
            <div className="flex justify-start">
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 max-w-sm">
                <p className="text-xs text-gray-500 mb-3">
                  Want a DMK specialist to follow up? Leave your email and we will be in touch.
                </p>
                <div className="space-y-2">
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="Your email *"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E]"
                  />
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your name (optional)"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E]"
                  />
                  <textarea
                    value={leadMessage}
                    onChange={(e) => setLeadMessage(e.target.value)}
                    placeholder="Leave a note (optional)"
                    rows={2}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E] resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleLeadSubmit}
                      className="px-4 py-2 text-sm bg-[#275B4E] text-white rounded-lg hover:bg-[#1e4a3f] transition"
                    >
                      Submit
                    </button>
                    <button
                      onClick={() => setShowLeadCapture(false)}
                      className="px-3 py-2 text-sm text-gray-400 hover:text-gray-600 transition"
                    >
                      No thanks
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          {leadSubmitted && (
            <div className="flex justify-start mt-1">
              <span className="text-xs text-[#275B4E]">Thanks! A DMK specialist will reach out soon.</span>
            </div>
          )}
        </div>
      </div>

      {/* Scroll to bottom */}
      {showScrollBtn && (
        <div className="flex justify-center -mt-12 relative z-10">
          <button
            onClick={() => scrollToBottom(true)}
            className="bg-white border border-gray-300 rounded-full p-2 shadow-lg hover:bg-gray-50 transition"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>
      )}

      {/* Input area */}
      {!chatDisabled && <div className="border-t border-gray-200 px-4 md:px-8 py-4">
        <div className="max-w-3xl mx-auto flex items-end gap-3">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            disabled={isSending}
            rows={1}
            className="flex-1 bg-white border border-[#ddd] rounded-xl px-4 py-3 text-sm text-[#1a1a1a] placeholder-gray-400 resize-none outline-none focus:border-[#275B4E] transition disabled:opacity-50 max-h-[76px] overflow-y-auto"
          />
          <button
            onClick={() => handleSend()}
            disabled={isSending || !input.trim()}
            className="bg-[#275B4E] hover:bg-[#1e4a3f] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl px-4 py-3 transition flex-shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          </button>
        </div>
        <div className="max-w-3xl mx-auto text-center mt-2">
          <button
            onClick={() => setShowHandoff(true)}
            className="text-[13px] text-gray-500"
          >
            Need to talk to a person?{" "}
            <span className="text-[#275B4E] underline hover:text-[#1e4a3f] transition-colors">Click here</span>
          </button>
        </div>
      </div>}

      {/* Handoff modal */}
      {showHandoff && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
            {handoffSubmitted ? (
              <div className="text-center py-6">
                <div className="text-[#275B4E] font-semibold mb-2">Request submitted!</div>
                <p className="text-gray-500 text-sm">A DMK team member will reach out to you shortly at {handoffEmail}.</p>
              </div>
            ) : (
              <>
                <h3 className="text-lg font-semibold text-[#1a1a1a] mb-4">Talk to a Person</h3>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={handoffName}
                    onChange={(e) => setHandoffName(e.target.value)}
                    placeholder="Your name *"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E]"
                  />
                  <input
                    type="email"
                    value={handoffEmail}
                    onChange={(e) => setHandoffEmail(e.target.value)}
                    placeholder="Your email *"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E]"
                  />
                  <textarea
                    value={handoffMessage}
                    onChange={(e) => setHandoffMessage(e.target.value)}
                    placeholder="How can we help? (optional)"
                    rows={3}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:border-[#275B4E] resize-none"
                  />
                </div>
                <div className="flex justify-end gap-3 mt-5">
                  <button
                    onClick={() => setShowHandoff(false)}
                    className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleHandoffSubmit}
                    disabled={handoffSubmitting}
                    className="px-4 py-2 text-sm bg-[#275B4E] text-white rounded-lg hover:bg-[#1e4a3f] transition disabled:opacity-50"
                  >
                    {handoffSubmitting ? "Submitting..." : "Submit"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
