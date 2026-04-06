"use client";

import { useState, useEffect, useCallback } from "react";
import { linkify } from "@/lib/format-utils";

const ACCENT = "#275B4E";

const PREDEFINED_TAGS = [
  "lead", "complaint", "product question", "treatment inquiry",
  "certification", "pricing", "technical issue", "compliment", "other",
];

const TAG_COLORS: Record<string, string> = {
  lead: "bg-blue-500/20 text-blue-300 border-blue-500/40",
  complaint: "bg-red-500/20 text-red-300 border-red-500/40",
  "product question": "bg-purple-500/20 text-purple-300 border-purple-500/40",
  "treatment inquiry": "bg-teal-500/20 text-teal-300 border-teal-500/40",
  certification: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
  pricing: "bg-green-500/20 text-green-300 border-green-500/40",
  "technical issue": "bg-orange-500/20 text-orange-300 border-orange-500/40",
  compliment: "bg-pink-500/20 text-pink-300 border-pink-500/40",
  other: "bg-gray-500/20 text-gray-300 border-gray-500/40",
};

function decodeLocation(val: string): string {
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

interface ConversationSession {
  id: string;
  sessionId: string;
  title: string;
  messageCount: number;
  lastMessageAt: string | null;
  userCity: string;
  userCountry: string;
  tags: string[];
  rating: string | null;
}

interface ConversationMessage {
  id: string;
  role: string;
  content: string;
  flagged: boolean;
  resolved: boolean;
  createdAt: string | null;
  responseTimeMs: number | null;
  tokensUsed: { input: number; output: number; total: number } | null;
}

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

export default function ConversationViewer({ idToken, initialRatingFilter }: { idToken: string; initialRatingFilter?: string }) {
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState<ConversationSession | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Filter state
  const [tagFilter, setTagFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState(initialRatingFilter || "");
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [sessionTags, setSessionTags] = useState<string[]>([]);

  // FAQ modal state
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqMessageId, setFaqMessageId] = useState("");
  const [faqSaving, setFaqSaving] = useState(false);
  const [faqSuccess, setFaqSuccess] = useState(false);
  const [faqPreviewing, setFaqPreviewing] = useState(false);
  const [faqPreviewQuestion, setFaqPreviewQuestion] = useState("");
  const [faqPreviewAnswer, setFaqPreviewAnswer] = useState("");
  const [faqInPreview, setFaqInPreview] = useState(false);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      if (tagFilter) params.set("tag", tagFilter);
      if (ratingFilter) params.set("rating", ratingFilter);
      const res = await fetch(`/api/admin/conversations?${params}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [idToken, page, search, tagFilter, ratingFilter]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Sync rating filter from prop (e.g. dashboard click)
  useEffect(() => {
    if (initialRatingFilter !== undefined) {
      setRatingFilter(initialRatingFilter);
      setPage(1);
    }
  }, [initialRatingFilter]);

  // Debounced search
  const [searchInput, setSearchInput] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  async function loadMessages(session: ConversationSession) {
    setSelectedSession(session);
    setSessionTags(session.tags || []);
    setShowTagDropdown(false);
    setLoadingMessages(true);
    try {
      const res = await fetch(
        `/api/admin/conversations/messages?sessionId=${encodeURIComponent(session.sessionId)}`,
        { headers: { Authorization: `Bearer ${idToken}` } }
      );
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages);
      }
    } catch {
      // silently fail
    } finally {
      setLoadingMessages(false);
    }
  }

  async function toggleTag(tag: string) {
    if (!selectedSession) return;
    const newTags = sessionTags.includes(tag)
      ? sessionTags.filter((t) => t !== tag)
      : [...sessionTags, tag];
    setSessionTags(newTags);
    // Update in session list too
    setSessions((prev) =>
      prev.map((s) => s.id === selectedSession.id ? { ...s, tags: newTags } : s)
    );
    try {
      await fetch("/api/admin/conversations/tag", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ sessionId: selectedSession.sessionId, tags: newTags }),
      });
    } catch { /* silently fail */ }
  }

  function openFaqModal(flaggedMsg: ConversationMessage) {
    // Find the user message before this flagged one
    const idx = messages.findIndex((m) => m.id === flaggedMsg.id);
    let question = "";
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        question = messages[i].content;
        break;
      }
    }
    setFaqQuestion(question);
    setFaqAnswer("");
    setFaqMessageId(flaggedMsg.id);
    setFaqSuccess(false);
    setFaqInPreview(false);
    setFaqPreviewQuestion("");
    setFaqPreviewAnswer("");
    setFaqModalOpen(true);
  }

  async function handleFaqPreview() {
    if (!faqAnswer.trim()) return;
    setFaqPreviewing(true);
    try {
      const res = await fetch("/api/admin/rewrite-faq", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ question: faqQuestion, answer: faqAnswer }),
      });
      if (!res.ok) throw new Error("Rewrite failed");
      const data = await res.json();
      setFaqPreviewQuestion(data.question);
      setFaqPreviewAnswer(data.answer);
      setFaqInPreview(true);
    } catch {
      setFaqPreviewQuestion(faqQuestion);
      setFaqPreviewAnswer(faqAnswer.trim());
      setFaqInPreview(true);
    } finally {
      setFaqPreviewing(false);
    }
  }

  async function handleFaqPublish() {
    if (!faqPreviewAnswer.trim()) return;
    setFaqSaving(true);
    try {
      const kbRes = await fetch("/api/admin/knowledge-base", {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!kbRes.ok) throw new Error("Failed to load KB");
      const kbData = await kbRes.json();
      const currentContent = kbData.content || "";

      const newEntry = `\n\nQ: ${faqPreviewQuestion}\nA: ${faqPreviewAnswer.trim()}`;
      const updatedContent = currentContent + newEntry;

      const saveRes = await fetch("/api/admin/knowledge-base", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ content: updatedContent }),
      });
      if (!saveRes.ok) throw new Error("Failed to save KB");

      await fetch("/api/admin/resolve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ messageId: faqMessageId }),
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === faqMessageId ? { ...m, resolved: true } : m
        )
      );

      setFaqSuccess(true);
      setTimeout(() => setFaqModalOpen(false), 1500);
    } catch {
      // silently fail
    } finally {
      setFaqSaving(false);
    }
  }

  return (
    <div className="flex gap-0 h-[calc(100vh-200px)] min-h-[500px]">
      {/* Left panel: conversation list */}
      <div className="w-[320px] flex-shrink-0 bg-gray-800 border border-gray-700 rounded-xl overflow-hidden flex flex-col">
        {/* Tag filter + Search */}
        <div className="p-3 border-b border-gray-700 space-y-2">
          <div className="flex gap-2">
            <select
              value={tagFilter}
              onChange={(e) => { setTagFilter(e.target.value); setPage(1); }}
              className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-[#275B4E]"
            >
              <option value="">All tags</option>
              {PREDEFINED_TAGS.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
            <select
              value={ratingFilter}
              onChange={(e) => { setRatingFilter(e.target.value); setPage(1); }}
              className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-[#275B4E]"
            >
              <option value="">All ratings</option>
              <option value="positive">Positive</option>
              <option value="negative">Negative</option>
              <option value="unrated">Unrated</option>
            </select>
          </div>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search titles & messages..."
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
          />
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <p className="text-gray-500 text-sm p-4 text-center">Loading...</p>
          ) : sessions.length === 0 ? (
            <p className="text-gray-500 text-sm p-4 text-center">No conversations found.</p>
          ) : (
            sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => loadMessages(session)}
                className={`w-full text-left px-4 py-3 border-b border-gray-700/50 transition hover:bg-gray-700/50 ${
                  selectedSession?.id === session.id
                    ? "bg-[#275B4E]/20 border-l-2 border-l-[#275B4E]"
                    : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-gray-200 line-clamp-2 flex-1">
                    {session.title}
                  </p>
                  <span className="text-xs bg-gray-700 text-gray-300 px-1.5 py-0.5 rounded-full flex-shrink-0">
                    {session.messageCount}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-gray-500">
                    {session.lastMessageAt
                      ? formatRelativeTime(session.lastMessageAt)
                      : "Unknown"}
                  </span>
                  {session.userCity && session.userCity !== "unknown" && (
                    <span className="text-xs text-gray-600">
                      {decodeLocation(session.userCity)}
                    </span>
                  )}
                </div>
                {session.tags && session.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {session.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className={`text-[10px] px-1.5 py-0.5 rounded-full border ${TAG_COLORS[tag] || TAG_COLORS.other}`}>
                        {tag}
                      </span>
                    ))}
                    {session.tags.length > 3 && (
                      <span className="text-[10px] text-gray-500">+{session.tags.length - 3}</span>
                    )}
                  </div>
                )}
              </button>
            ))
          )}
        </div>

        {/* Pagination */}
        <div className="border-t border-gray-700 px-3 py-2 flex items-center justify-between">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="text-xs px-3 py-1.5 rounded-lg text-gray-300 bg-gray-700 hover:bg-gray-600 transition disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-gray-500">
            {page}/{totalPages || 1} ({total})
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="text-xs px-3 py-1.5 rounded-lg text-gray-300 bg-gray-700 hover:bg-gray-600 transition disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Right panel: transcript */}
      <div className="flex-1 bg-gray-800 border border-gray-700 rounded-xl ml-4 overflow-hidden flex flex-col">
        {!selectedSession ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-gray-500">Select a conversation to view the transcript</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="border-b border-gray-700 px-5 py-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-gray-100 font-semibold">{selectedSession.title}</h3>
                  <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                    {selectedSession.lastMessageAt && (
                      <span>
                        {new Date(selectedSession.lastMessageAt).toLocaleString()}
                      </span>
                    )}
                    {selectedSession.userCity && selectedSession.userCity !== "unknown" && (
                      <span>
                        {decodeLocation(selectedSession.userCity)}, {decodeLocation(selectedSession.userCountry)}
                      </span>
                    )}
                    <span>{selectedSession.messageCount} messages</span>
                  </div>
                </div>
                <div className="relative">
                  <button
                    onClick={() => setShowTagDropdown(!showTagDropdown)}
                    className="text-xs px-3 py-1.5 rounded-lg font-medium text-gray-300 bg-gray-700 hover:bg-gray-600 transition"
                  >
                    Tag
                  </button>
                  {showTagDropdown && (
                    <div className="absolute right-0 top-9 w-48 bg-gray-700 border border-gray-600 rounded-lg shadow-lg z-10 py-1 max-h-64 overflow-y-auto">
                      {PREDEFINED_TAGS.map((tag) => (
                        <label key={tag} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sessionTags.includes(tag)}
                            onChange={() => toggleTag(tag)}
                            className="accent-[#275B4E] w-3.5 h-3.5"
                          />
                          <span className="text-xs text-gray-200">{tag}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {sessionTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {sessionTags.map((tag) => (
                    <span key={tag} className={`text-xs px-2 py-0.5 rounded-full border ${TAG_COLORS[tag] || TAG_COLORS.other}`}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {loadingMessages ? (
                <p className="text-gray-500 text-sm text-center py-8">Loading messages...</p>
              ) : (
                messages.map((msg) => (
                  <div key={msg.id}>
                    <div
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-[#275B4E] text-white rounded-br-sm"
                            : `text-gray-200 ${
                                msg.flagged && !msg.resolved
                                  ? "border-l-2 border-red-500 pl-3"
                                  : ""
                              }`
                        }`}
                      >
                        {msg.role === "user" ? (
                          <div className="whitespace-pre-wrap">{msg.content}</div>
                        ) : (
                          <div>{linkify(msg.content, "text-[#5bb89a] underline hover:text-[#7dd4b3] break-all")}</div>
                        )}
                      </div>
                    </div>
                    <div
                      className={`flex items-center gap-2 mt-1 ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <span className="text-xs text-gray-600">
                        {msg.createdAt
                          ? new Date(msg.createdAt).toLocaleTimeString()
                          : ""}
                      </span>
                      {msg.role === "assistant" && msg.flagged && !msg.resolved && (
                        <button
                          onClick={() => openFaqModal(msg)}
                          className="text-xs px-2 py-0.5 rounded border border-gray-600 text-gray-400 hover:text-gray-200 hover:border-gray-400 transition"
                        >
                          Add to FAQ
                        </button>
                      )}
                      {msg.role === "assistant" && msg.flagged && msg.resolved && (
                        <span className="text-xs text-gray-600">Resolved</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* FAQ Modal */}
      {faqModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-lg w-full mx-4">
            {faqSuccess ? (
              <div className="text-center py-8">
                <div className="text-green-400 text-lg font-semibold mb-2">
                  Added to Knowledge Base
                </div>
                <p className="text-gray-400 text-sm">
                  The FAQ has been published and the question has been resolved.
                </p>
              </div>
            ) : faqInPreview ? (
              <>
                <h3 className="text-lg font-semibold text-gray-100 mb-4">Preview FAQ Entry</h3>
                <div className="mb-4">
                  <label className="text-sm text-gray-400 mb-1 block">Question</label>
                  <textarea
                    value={faqPreviewQuestion}
                    onChange={(e) => setFaqPreviewQuestion(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none"
                  />
                </div>
                <div className="mb-5">
                  <label className="text-sm text-gray-400 mb-1 block">Answer</label>
                  <textarea
                    value={faqPreviewAnswer}
                    onChange={(e) => setFaqPreviewAnswer(e.target.value)}
                    rows={5}
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none"
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setFaqInPreview(false)}
                    className="px-4 py-2 rounded-lg text-gray-300 text-sm hover:bg-gray-700 transition"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleFaqPublish}
                    disabled={faqSaving || !faqPreviewAnswer.trim()}
                    className="px-4 py-2 rounded-lg text-white text-sm font-medium transition disabled:opacity-50"
                    style={{ background: ACCENT }}
                  >
                    {faqSaving ? "Publishing..." : "Publish"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold text-gray-100 mb-4">
                  Add to FAQ
                </h3>
                <div className="mb-4">
                  <label className="text-sm text-gray-400 mb-1 block">
                    User&apos;s Question
                  </label>
                  <div className="bg-gray-900 rounded-lg px-3 py-2 text-sm text-gray-300">
                    {faqQuestion || "No question found"}
                  </div>
                </div>
                <div className="mb-5">
                  <label className="text-sm text-gray-400 mb-1 block">
                    Answer
                  </label>
                  <textarea
                    value={faqAnswer}
                    onChange={(e) => setFaqAnswer(e.target.value)}
                    placeholder="Type the answer..."
                    rows={4}
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none"
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setFaqModalOpen(false)}
                    className="px-4 py-2 rounded-lg text-gray-300 text-sm hover:bg-gray-700 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleFaqPreview}
                    disabled={faqPreviewing || !faqAnswer.trim()}
                    className="px-4 py-2 rounded-lg text-white text-sm font-medium transition disabled:opacity-50"
                    style={{ background: ACCENT }}
                  >
                    {faqPreviewing ? "Rewriting..." : "Preview"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
