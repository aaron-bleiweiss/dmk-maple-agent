"use client";

import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";

interface FlaggedQuestion {
  question: string;
  timestamp: string;
  sessionId: string;
  messageId: string;
  resolved: boolean;
}

interface Stats {
  totalSessions: number;
  totalMessages: number;
  answerRate: number;
  uniqueIps: number;
  avgMessagesPerSession: number;
  chatVolumeOverTime: Array<{ date: string; count: number }>;
  flaggedQuestions: FlaggedQuestion[];
  topThemes: Array<{ question: string; count: number }>;
  qualityBreakdown: { answered: number; flagged: number };
  costTracker: {
    totalTokens: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    estimatedCost: number;
    avgCostPerSession: number;
  };
  geography: Array<{ location: string; count: number }>;
  messagesByHour: Array<{ hour: string; count: number }>;
  conversationDepth: Array<{ range: string; count: number }>;
  chatEnabled: boolean;
  chatToggledAt: string | null;
  errorLogs: Array<{
    id: string;
    error: string;
    stack: string;
    endpoint: string;
    sessionId: string | null;
    createdAt: string | null;
  }>;
  recentErrorCount: number;
  errorAlert: boolean;
}

const ACCENT = "#275B4E";
const ACCENT_DARK = "#0F3029";
const FLAGGED_COLOR = "#E74C3C";
const PIE_COLORS = [ACCENT, FLAGGED_COLOR];

const darkTooltipStyle = {
  contentStyle: {
    background: "#1f2937",
    border: "1px solid #374151",
    borderRadius: "8px",
    color: "#f3f4f6",
    fontSize: "13px",
  },
  itemStyle: { color: "#f3f4f6" },
  labelStyle: { color: "#9ca3af" },
};

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
}) {
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
      <p className="text-sm text-gray-400 mb-1">{title}</p>
      <p className="text-2xl font-bold text-gray-100">{value}</p>
      {subtitle && (
        <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
      )}
    </div>
  );
}

function exportFlaggedCSV(flagged: FlaggedQuestion[], includeResolved: boolean) {
  const data = includeResolved
    ? flagged
    : flagged.filter((fq) => !fq.resolved);
  const header = "Question,Timestamp,Session ID,Resolved";
  const rows = data.map(
    (fq) =>
      `"${fq.question.replace(/"/g, '""')}","${fq.timestamp}","${fq.sessionId}","${fq.resolved ? "Yes" : "No"}"`
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const date = new Date().toISOString().split("T")[0];
  a.href = url;
  a.download = `dmk-flagged-questions-${date}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminDashboard({ idToken }: { idToken: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [showResolved, setShowResolved] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [chatToggledAt, setChatToggledAt] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [showDisableModal, setShowDisableModal] = useState(false);
  const [expandedError, setExpandedError] = useState<string | null>(null);
  const [showClearErrorsModal, setShowClearErrorsModal] = useState(false);
  const [clearingErrors, setClearingErrors] = useState(false);

  // FAQ modal state
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqMessageId, setFaqMessageId] = useState("");
  const [faqSaving, setFaqSaving] = useState(false);
  const [faqSuccess, setFaqSuccess] = useState(false);

  // Suggested questions state
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [sqEditing, setSqEditing] = useState(false);
  const [sqDraft, setSqDraft] = useState<string[]>([]);
  const [sqLoading, setSqLoading] = useState(true);
  const [sqSaving, setSqSaving] = useState(false);

  // Live visitors
  const [activeVisitors, setActiveVisitors] = useState<number>(0);

  // Business hours state
  const [bhEnabled, setBhEnabled] = useState(false);
  const [bhTimezone, setBhTimezone] = useState("America/Los_Angeles");
  const [bhSchedule, setBhSchedule] = useState<Record<string, { open?: string; close?: string; enabled: boolean }>>({
    monday: { open: "09:00", close: "17:00", enabled: true },
    tuesday: { open: "09:00", close: "17:00", enabled: true },
    wednesday: { open: "09:00", close: "17:00", enabled: true },
    thursday: { open: "09:00", close: "17:00", enabled: true },
    friday: { open: "09:00", close: "17:00", enabled: true },
    saturday: { enabled: false },
    sunday: { enabled: false },
  });
  const [bhMessage, setBhMessage] = useState("");
  const [bhSaving, setBhSaving] = useState(false);
  const [bhLoading, setBhLoading] = useState(true);

  // Announcement state
  const [annEnabled, setAnnEnabled] = useState(false);
  const [annText, setAnnText] = useState("");
  const [annStyle, setAnnStyle] = useState<"info" | "warning" | "success">("info");
  const [annSaving, setAnnSaving] = useState(false);
  const [annLoading, setAnnLoading] = useState(true);

  // Handoff requests state
  interface HandoffRequest {
    id: string;
    name: string;
    email: string;
    message: string;
    conversationContext: string;
    createdAt: string | null;
    status: string;
    assignedTo: string;
    notes: string;
  }
  const [handoffs, setHandoffs] = useState<HandoffRequest[]>([]);
  const [handoffsLoading, setHandoffsLoading] = useState(true);
  const [expandedHandoff, setExpandedHandoff] = useState<string | null>(null);
  const [handoffNotes, setHandoffNotes] = useState("");

  async function handleResolve(messageId: string) {
    setResolving(messageId);
    try {
      const res = await fetch("/api/admin/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ messageId }),
      });
      if (res.ok && stats) {
        setStats({
          ...stats,
          flaggedQuestions: stats.flaggedQuestions.map((fq) =>
            fq.messageId === messageId ? { ...fq, resolved: true } : fq
          ),
        });
      }
    } catch {
      // silently fail
    } finally {
      setResolving(null);
    }
  }

  async function handleToggleChat() {
    setToggling(true);
    try {
      const res = await fetch("/api/admin/toggle-chat", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setChatEnabled(data.enabled);
        setChatToggledAt(data.toggledAt);
      }
    } catch {
      // silently fail
    } finally {
      setToggling(false);
      setShowDisableModal(false);
    }
  }

  async function handleClearErrors() {
    setClearingErrors(true);
    try {
      const res = await fetch("/api/admin/clear-errors", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok && stats) {
        setStats({
          ...stats,
          errorLogs: [],
          recentErrorCount: 0,
          errorAlert: false,
        });
      }
    } catch {
      // silently fail
    } finally {
      setClearingErrors(false);
      setShowClearErrorsModal(false);
    }
  }

  function openFaqModal(fq: FlaggedQuestion) {
    setFaqQuestion(fq.question);
    setFaqAnswer("");
    setFaqMessageId(fq.messageId);
    setFaqSuccess(false);
    setFaqModalOpen(true);
  }

  async function handleFaqSubmit() {
    if (!faqAnswer.trim()) return;
    setFaqSaving(true);
    try {
      const kbRes = await fetch("/api/admin/knowledge-base", {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!kbRes.ok) throw new Error("Failed to load KB");
      const kbData = await kbRes.json();
      const currentContent = kbData.content || "";
      const newEntry = `\n\nQ: ${faqQuestion}\nA: ${faqAnswer.trim()}`;
      const updatedContent = currentContent + newEntry;

      const saveRes = await fetch("/api/admin/knowledge-base", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ content: updatedContent }),
      });
      if (!saveRes.ok) throw new Error("Failed to save KB");

      await fetch("/api/admin/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ messageId: faqMessageId }),
      });

      if (stats) {
        setStats({
          ...stats,
          flaggedQuestions: stats.flaggedQuestions.map((fq) =>
            fq.messageId === faqMessageId ? { ...fq, resolved: true } : fq
          ),
        });
      }

      setFaqSuccess(true);
      setTimeout(() => setFaqModalOpen(false), 1500);
    } catch {
      // silently fail
    } finally {
      setFaqSaving(false);
    }
  }

  // Load suggested questions
  useEffect(() => {
    fetch("/api/admin/suggested-questions", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => (res.ok ? res.json() : { questions: [] }))
      .then((data) => setSuggestedQuestions(data.questions || []))
      .catch(() => {})
      .finally(() => setSqLoading(false));
  }, [idToken]);

  // Load business hours
  useEffect(() => {
    fetch("/api/admin/business-hours", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setBhEnabled(data.enabled || false);
          setBhTimezone(data.timezone || "America/Los_Angeles");
          if (data.schedule) setBhSchedule(data.schedule);
          setBhMessage(data.afterHoursMessage || "");
        }
      })
      .catch(() => {})
      .finally(() => setBhLoading(false));
  }, [idToken]);

  // Load announcement
  useEffect(() => {
    fetch("/api/admin/announcement", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setAnnEnabled(data.enabled || false);
          setAnnText(data.text || "");
          setAnnStyle(data.style || "info");
        }
      })
      .catch(() => {})
      .finally(() => setAnnLoading(false));
  }, [idToken]);

  // Load handoff requests
  useEffect(() => {
    fetch("/api/admin/handoffs", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => (res.ok ? res.json() : { handoffs: [] }))
      .then((data) => setHandoffs(data.handoffs || []))
      .catch(() => {})
      .finally(() => setHandoffsLoading(false));
  }, [idToken]);

  async function saveBusinessHours() {
    setBhSaving(true);
    try {
      await fetch("/api/admin/business-hours", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ enabled: bhEnabled, timezone: bhTimezone, schedule: bhSchedule, afterHoursMessage: bhMessage }),
      });
    } catch { /* silently fail */ }
    finally { setBhSaving(false); }
  }

  async function saveAnnouncement() {
    setAnnSaving(true);
    try {
      await fetch("/api/admin/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ enabled: annEnabled, text: annText, style: annStyle }),
      });
    } catch { /* silently fail */ }
    finally { setAnnSaving(false); }
  }

  async function updateHandoff(handoffId: string, updates: { status?: string; assignedTo?: string; notes?: string }) {
    try {
      const res = await fetch("/api/admin/handoffs/update", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ handoffId, ...updates }),
      });
      if (res.ok) {
        setHandoffs((prev) => prev.map((h) => (h.id === handoffId ? { ...h, ...updates } : h)));
      }
    } catch { /* silently fail */ }
  }

  async function saveSuggestedQuestions() {
    setSqSaving(true);
    try {
      const filtered = sqDraft.filter((q) => q.trim().length > 0);
      const res = await fetch("/api/admin/suggested-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ questions: filtered }),
      });
      if (res.ok) {
        const data = await res.json();
        setSuggestedQuestions(data.questions || filtered);
        setSqEditing(false);
      }
    } catch {
      // silently fail
    } finally {
      setSqSaving(false);
    }
  }

  useEffect(() => {
    fetch("/api/admin/stats", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => {
        if (res.status === 401) throw new Error("Unauthorized");
        if (!res.ok) throw new Error("Failed to load");
        return res.json();
      })
      .then((data) => {
        setStats(data);
        setChatEnabled(data.chatEnabled);
        setChatToggledAt(data.chatToggledAt);
        if (data.activeVisitors !== undefined) setActiveVisitors(data.activeVisitors);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Poll for live visitor count every 30 seconds
  useEffect(() => {
    if (!idToken) return;
    const interval = setInterval(() => {
      fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${idToken}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.activeVisitors !== undefined) setActiveVisitors(data.activeVisitors);
        })
        .catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [idToken]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-lg">Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-red-400 text-lg">{error}</p>
      </div>
    );
  }

  if (!stats) return null;

  const filteredFlagged = showResolved
    ? stats.flaggedQuestions
    : stats.flaggedQuestions.filter((fq) => !fq.resolved);
  const sortedFlagged = [...filteredFlagged].sort((a, b) => {
    const diff =
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    return sortOrder === "asc" ? diff : -diff;
  });

  const pieData = [
    { name: "Answered", value: stats.qualityBreakdown.answered },
    { name: "Flagged", value: stats.qualityBreakdown.flagged },
  ];

  const themeChartData = stats.topThemes.slice(0, 10).map((t) => ({
    question: t.question.length > 40 ? t.question.slice(0, 40) + "..." : t.question,
    count: t.count,
  }));

  return (
    <div className="space-y-6">
      {/* Chat Kill Switch + Live Visitors */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 flex items-center justify-between">
        {/* Left: live visitors */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
            <div className="absolute w-2.5 h-2.5 rounded-full bg-green-500 animate-ping" />
          </div>
          <span className="text-sm text-gray-300">
            <span className="font-semibold text-gray-100">{activeVisitors}</span> active now
          </span>
        </div>
        {/* Right: status + toggle */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div
                className={`w-3 h-3 rounded-full ${chatEnabled ? "bg-green-500" : "bg-red-500"}`}
              />
              {stats.recentErrorCount > 0 && (
                <div className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              )}
            </div>
            <div>
              <span className={`font-semibold ${chatEnabled ? "text-green-400" : "text-red-400"}`}>
                {chatEnabled ? "Chat Active" : "Chat Disabled"}
              </span>
              {chatToggledAt && (
                <p className="text-xs text-gray-500 mt-0.5">
                  Last toggled: {new Date(chatToggledAt).toLocaleString()}
                </p>
              )}
            </div>
          </div>
          {chatEnabled ? (
            <button
              onClick={() => setShowDisableModal(true)}
              disabled={toggling}
              className="px-4 py-2 rounded-lg border border-red-500 text-red-400 text-sm font-medium hover:bg-red-500/10 transition disabled:opacity-50"
            >
              {toggling ? "Toggling..." : "Disable Chat"}
            </button>
          ) : (
            <button
              onClick={handleToggleChat}
              disabled={toggling}
              className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition disabled:opacity-50"
            >
              {toggling ? "Toggling..." : "Enable Chat"}
            </button>
          )}
        </div>
      </div>

      {/* Disable Confirmation Modal */}
      {showDisableModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-md mx-4">
            <h3 className="text-lg font-semibold text-gray-100 mb-3">Disable Chat?</h3>
            <p className="text-gray-400 text-sm mb-6">
              This will hide the chat widget from dannemking.com. All visitors will no longer see the chatbot. Are you sure you want to disable it?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowDisableModal(false)}
                className="px-4 py-2 rounded-lg text-gray-300 text-sm hover:bg-gray-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleToggleChat}
                disabled={toggling}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition disabled:opacity-50"
              >
                {toggling ? "Disabling..." : "Confirm Disable"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <StatCard title="Total Conversations" value={stats.totalSessions} />
        <StatCard title="Total Messages" value={stats.totalMessages} />
        <StatCard
          title="Answer Rate"
          value={`${stats.answerRate.toFixed(1)}%`}
          subtitle="% not flagged"
        />
        <StatCard title="Unique Users" value={stats.uniqueIps} />
        <StatCard
          title="Avg Msgs/Conversation"
          value={stats.avgMessagesPerSession.toFixed(1)}
        />
        <StatCard
          title="Satisfaction"
          value={
            (stats as Stats & { satisfactionRate?: number }).satisfactionRate !== undefined
              ? `${((stats as Stats & { satisfactionRate?: number }).satisfactionRate ?? 0).toFixed(0)}%`
              : "N/A"
          }
          subtitle={
            (stats as Stats & { totalRated?: number }).totalRated
              ? `${(stats as Stats & { positiveCount?: number }).positiveCount ?? 0} positive, ${(stats as Stats & { negativeCount?: number }).negativeCount ?? 0} negative`
              : "No ratings yet"
          }
        />
      </div>

      {/* Suggested Questions */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-100">
            Suggested Questions
          </h3>
          {!sqLoading && !sqEditing && (
            <button
              onClick={() => { setSqDraft([...suggestedQuestions]); setSqEditing(true); }}
              className="text-sm px-3 py-1.5 rounded-lg font-medium text-gray-300 bg-gray-700 hover:bg-gray-600 transition"
            >
              Edit
            </button>
          )}
        </div>
        {sqLoading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : sqEditing ? (
          <div className="space-y-3">
            {sqDraft.map((q, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="text"
                  value={q}
                  onChange={(e) => {
                    const updated = [...sqDraft];
                    updated[i] = e.target.value;
                    setSqDraft(updated);
                  }}
                  placeholder="Type a question..."
                  className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
                />
                <button
                  onClick={() => setSqDraft(sqDraft.filter((_, j) => j !== i))}
                  className="text-gray-500 hover:text-red-400 transition p-1 text-sm"
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex items-center gap-3 pt-1">
              {sqDraft.length < 4 && (
                <button
                  onClick={() => setSqDraft([...sqDraft, ""])}
                  className="text-sm px-3 py-1.5 rounded-lg font-medium text-gray-300 bg-gray-700 hover:bg-gray-600 transition"
                >
                  Add Question
                </button>
              )}
              <button
                onClick={saveSuggestedQuestions}
                disabled={sqSaving}
                className="text-sm px-4 py-1.5 rounded-lg font-medium text-white transition disabled:opacity-50"
                style={{ background: ACCENT }}
              >
                {sqSaving ? "Saving..." : "Save"}
              </button>
              <button
                onClick={() => setSqEditing(false)}
                className="text-sm px-3 py-1.5 rounded-lg font-medium text-gray-400 hover:text-gray-200 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : suggestedQuestions.length === 0 ? (
          <p className="text-gray-500 text-sm">No suggested questions configured. Click Edit to add some.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions.map((q, i) => (
              <span
                key={i}
                className="px-3 py-1.5 rounded-full border border-gray-600 text-sm text-gray-200 bg-gray-700/50"
              >
                {q}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Business Hours */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-100">Business Hours</h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-sm text-gray-400">{bhEnabled ? "Enabled" : "Disabled"}</span>
            <button
              onClick={() => setBhEnabled(!bhEnabled)}
              className={`relative w-10 h-5 rounded-full transition ${bhEnabled ? "bg-[#275B4E]" : "bg-gray-600"}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${bhEnabled ? "translate-x-5" : ""}`} />
            </button>
          </label>
        </div>
        {bhLoading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-sm text-gray-400 mb-1 block">Timezone</label>
              <select
                value={bhTimezone}
                onChange={(e) => setBhTimezone(e.target.value)}
                className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-[#275B4E] w-full max-w-xs"
              >
                <option value="America/New_York">Eastern (ET)</option>
                <option value="America/Chicago">Central (CT)</option>
                <option value="America/Denver">Mountain (MT)</option>
                <option value="America/Los_Angeles">Pacific (PT)</option>
                <option value="America/Anchorage">Alaska (AKT)</option>
                <option value="Pacific/Honolulu">Hawaii (HT)</option>
              </select>
            </div>
            <div className="space-y-2">
              {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => (
                <div key={day} className="flex items-center gap-3">
                  <label className="flex items-center gap-2 w-28 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bhSchedule[day]?.enabled || false}
                      onChange={(e) => setBhSchedule((prev) => ({ ...prev, [day]: { ...prev[day], enabled: e.target.checked } }))}
                      className="accent-[#275B4E] w-4 h-4"
                    />
                    <span className="text-sm text-gray-300 capitalize">{day}</span>
                  </label>
                  {bhSchedule[day]?.enabled && (
                    <>
                      <input
                        type="time"
                        value={bhSchedule[day]?.open || "09:00"}
                        onChange={(e) => setBhSchedule((prev) => ({ ...prev, [day]: { ...prev[day], open: e.target.value } }))}
                        className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200"
                      />
                      <span className="text-gray-500 text-xs">to</span>
                      <input
                        type="time"
                        value={bhSchedule[day]?.close || "17:00"}
                        onChange={(e) => setBhSchedule((prev) => ({ ...prev, [day]: { ...prev[day], close: e.target.value } }))}
                        className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200"
                      />
                    </>
                  )}
                </div>
              ))}
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">After-hours message</label>
              <textarea
                value={bhMessage}
                onChange={(e) => setBhMessage(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none"
                placeholder="Message shown outside business hours..."
              />
            </div>
            <button
              onClick={saveBusinessHours}
              disabled={bhSaving}
              className="text-sm px-4 py-1.5 rounded-lg font-medium text-white transition disabled:opacity-50"
              style={{ background: ACCENT }}
            >
              {bhSaving ? "Saving..." : "Save Business Hours"}
            </button>
          </div>
        )}
      </div>

      {/* Announcement */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-100">Announcement</h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-sm text-gray-400">{annEnabled ? "Enabled" : "Disabled"}</span>
            <button
              onClick={() => setAnnEnabled(!annEnabled)}
              className={`relative w-10 h-5 rounded-full transition ${annEnabled ? "bg-[#275B4E]" : "bg-gray-600"}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${annEnabled ? "translate-x-5" : ""}`} />
            </button>
          </label>
        </div>
        {annLoading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-sm text-gray-400 mb-1 block">Message</label>
              <input
                type="text"
                value={annText}
                onChange={(e) => setAnnText(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
                placeholder="Announcement message..."
              />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-2 block">Style</label>
              <div className="flex gap-2">
                {(["info", "warning", "success"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setAnnStyle(s)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition border ${
                      annStyle === s
                        ? s === "info" ? "bg-blue-500/20 border-blue-500 text-blue-300"
                          : s === "warning" ? "bg-yellow-500/20 border-yellow-500 text-yellow-300"
                          : "bg-green-500/20 border-green-500 text-green-300"
                        : "border-gray-600 text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            {annText && (
              <div>
                <label className="text-sm text-gray-400 mb-1 block">Preview</label>
                <div className={`px-4 py-2.5 rounded-lg text-sm ${
                  annStyle === "info" ? "bg-blue-500/10 text-blue-200 border border-blue-500/30"
                    : annStyle === "warning" ? "bg-yellow-500/10 text-yellow-200 border border-yellow-500/30"
                    : "bg-green-500/10 text-green-200 border border-green-500/30"
                }`}>
                  {annText}
                </div>
              </div>
            )}
            <button
              onClick={saveAnnouncement}
              disabled={annSaving}
              className="text-sm px-4 py-1.5 rounded-lg font-medium text-white transition disabled:opacity-50"
              style={{ background: ACCENT }}
            >
              {annSaving ? "Saving..." : "Save Announcement"}
            </button>
          </div>
        )}
      </div>

      {/* Handoff Requests */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-semibold text-gray-100">Handoff Requests</h3>
            {handoffs.filter((h) => h.status === "pending").length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-xs font-medium">
                {handoffs.filter((h) => h.status === "pending").length} pending
              </span>
            )}
          </div>
        </div>
        {handoffsLoading ? (
          <p className="text-gray-500 text-sm">Loading...</p>
        ) : handoffs.length === 0 ? (
          <p className="text-gray-500">No handoff requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">Name</th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">Email</th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">Message</th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">Date</th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">Status</th>
                  <th className="py-2 w-24" />
                </tr>
              </thead>
              <tbody>
                {handoffs.map((h) => (
                  <tr key={h.id} className="border-b border-gray-700/50 last:border-0">
                    <td className="py-2.5 pr-4 text-gray-200">{h.name}</td>
                    <td className="py-2.5 pr-4 text-gray-300">{h.email}</td>
                    <td className="py-2.5 pr-4 text-gray-400 max-w-[200px] truncate">{h.message || "—"}</td>
                    <td className="py-2.5 pr-4 text-gray-400 whitespace-nowrap">
                      {h.createdAt ? new Date(h.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <select
                        value={h.status}
                        onChange={(e) => updateHandoff(h.id, { status: e.target.value })}
                        className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-xs text-gray-200 focus:outline-none focus:ring-1 focus:ring-[#275B4E]"
                      >
                        <option value="pending">Pending</option>
                        <option value="in-progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-2.5 text-center">
                      <button
                        onClick={() => {
                          if (expandedHandoff === h.id) {
                            setExpandedHandoff(null);
                          } else {
                            setExpandedHandoff(h.id);
                            setHandoffNotes(h.notes || "");
                          }
                        }}
                        className="text-xs px-2 py-1 rounded border border-gray-600 text-gray-400 hover:text-gray-200 hover:border-gray-400 transition"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {expandedHandoff && (() => {
              const h = handoffs.find((x) => x.id === expandedHandoff);
              if (!h) return null;
              return (
                <div className="mt-3 p-4 bg-gray-900 rounded-lg space-y-3">
                  {h.conversationContext && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Conversation Context</p>
                      <pre className="text-xs text-gray-400 whitespace-pre-wrap">{h.conversationContext}</pre>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Notes</p>
                    <textarea
                      value={handoffNotes}
                      onChange={(e) => setHandoffNotes(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none"
                      placeholder="Add notes..."
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        updateHandoff(expandedHandoff, { notes: handoffNotes });
                        setExpandedHandoff(null);
                      }}
                      className="text-sm px-3 py-1 rounded-lg font-medium text-white transition"
                      style={{ background: ACCENT }}
                    >
                      Save
                    </button>
                    {h.status === "pending" && (
                      <button
                        onClick={() => updateHandoff(h.id, { status: "in-progress", assignedTo: "self" })}
                        className="text-sm px-3 py-1 rounded-lg font-medium border border-gray-600 text-gray-300 hover:border-gray-400 transition"
                      >
                        Assign to Self
                      </button>
                    )}
                    <button
                      onClick={() => setExpandedHandoff(null)}
                      className="text-sm px-3 py-1 rounded-lg font-medium text-gray-400 hover:text-gray-200 transition"
                    >
                      Close
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Chat Volume Over Time */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-gray-100 mb-4">
          Chat Volume (Last 30 Days)
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={stats.chatVolumeOverTime}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12, fill: "#9ca3af" }}
              tickFormatter={(v) => v.slice(5)}
              stroke="#4b5563"
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "#9ca3af" }}
              stroke="#4b5563"
            />
            <Tooltip {...darkTooltipStyle} />
            <Line
              type="monotone"
              dataKey="count"
              stroke={ACCENT}
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Response Quality & Cost Tracker row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-gray-100 mb-4">
            Response Quality
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                dataKey="value"
                label={(props: { name?: string; percent?: number }) =>
                  `${props.name || ""} ${((props.percent || 0) * 100).toFixed(0)}%`
                }
                labelLine={{ stroke: "#6b7280" }}
              >
                {pieData.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i]} />
                ))}
              </Pie>
              <Tooltip {...darkTooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-gray-100 mb-4">
            Cost Tracker
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-400">Total Tokens</span>
              <span className="font-medium text-gray-100">
                {stats.costTracker.totalTokens.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Input Tokens</span>
              <span className="font-medium text-gray-100">
                {stats.costTracker.totalInputTokens.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Output Tokens</span>
              <span className="font-medium text-gray-100">
                {stats.costTracker.totalOutputTokens.toLocaleString()}
              </span>
            </div>
            <div className="border-t border-gray-700 pt-3">
              <div className="flex justify-between">
                <span className="text-gray-400">Estimated Cost</span>
                <span className="font-bold" style={{ color: ACCENT }}>
                  ${stats.costTracker.estimatedCost.toFixed(4)}
                </span>
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Avg Cost/Conversation</span>
              <span className="font-medium text-gray-100">
                ${stats.costTracker.avgCostPerSession.toFixed(4)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Flagged Questions */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-100">
            Flagged Questions
          </h3>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showResolved}
                onChange={(e) => setShowResolved(e.target.checked)}
                className="accent-[#275B4E] w-4 h-4"
              />
              Show resolved
            </label>
            <button
              onClick={() =>
                exportFlaggedCSV(stats.flaggedQuestions, showResolved)
              }
              className="text-sm px-3 py-1.5 rounded-lg font-medium text-white transition"
              style={{ background: ACCENT }}
              disabled={stats.flaggedQuestions.length === 0}
            >
              Export CSV
            </button>
            <button
              onClick={() =>
                setSortOrder((o) => (o === "asc" ? "desc" : "asc"))
              }
              className="text-sm px-3 py-1.5 rounded-lg font-medium text-gray-300 bg-gray-700 hover:bg-gray-600 transition"
            >
              Sort {sortOrder === "desc" ? "↑ Oldest" : "↓ Newest"}
            </button>
          </div>
        </div>
        {sortedFlagged.length === 0 ? (
          <p className="text-gray-500">
            {showResolved
              ? "No flagged questions yet."
              : "No unresolved flagged questions."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Question
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Timestamp
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Session ID
                  </th>
                  <th className="py-2 w-32" />
                </tr>
              </thead>
              <tbody>
                {sortedFlagged.map((fq) => (
                  <tr
                    key={fq.messageId}
                    className={`border-b border-gray-700/50 last:border-0 ${
                      fq.resolved ? "opacity-50" : ""
                    }`}
                  >
                    <td
                      className={`py-2.5 pr-4 ${
                        fq.resolved
                          ? "text-gray-500 line-through"
                          : "text-gray-200"
                      }`}
                    >
                      {fq.question}
                    </td>
                    <td className="py-2.5 pr-4 text-gray-400 whitespace-nowrap">
                      {fq.timestamp !== "Unknown"
                        ? new Date(fq.timestamp).toLocaleString()
                        : "Unknown"}
                    </td>
                    <td className="py-2.5 pr-4 text-gray-500 font-mono text-xs">
                      {fq.sessionId}
                    </td>
                    <td className="py-2.5 text-center">
                      {!fq.resolved && (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => openFaqModal(fq)}
                            className="text-xs px-2 py-0.5 rounded border border-gray-600 text-gray-400 hover:text-gray-200 hover:border-gray-400 transition"
                          >
                            Add to FAQ
                          </button>
                          <button
                            onClick={() => handleResolve(fq.messageId)}
                            disabled={resolving === fq.messageId}
                            className="text-gray-500 hover:text-red-400 transition p-1"
                            title="Mark as resolved"
                          >
                            {resolving === fq.messageId ? (
                              <span className="text-xs">...</span>
                            ) : (
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2}
                                className="w-4 h-4"
                              >
                                <path d="M18 6L6 18M6 6l12 12" />
                              </svg>
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Error Logs */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-semibold text-gray-100">
              Error Logs
            </h3>
            {stats.recentErrorCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-xs font-medium">
                {stats.recentErrorCount} in 24h
              </span>
            )}
            {stats.errorAlert && (
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-xs font-medium animate-pulse">
                Alert: 5+ errors/hour
              </span>
            )}
          </div>
          {stats.errorLogs.length > 0 && (
            <button
              onClick={() => setShowClearErrorsModal(true)}
              className="text-sm px-3 py-1.5 rounded-lg font-medium border border-red-500 text-red-400 hover:bg-red-500/10 transition"
            >
              Clear All
            </button>
          )}
        </div>
        {stats.errorLogs.length === 0 ? (
          <p className="text-gray-500">No errors logged.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Time
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Endpoint
                  </th>
                  <th className="text-left py-2 text-gray-400 font-medium">
                    Error Message
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.errorLogs.map((log) => (
                  <tr key={log.id} className="border-b border-gray-700/50 last:border-0">
                    <td colSpan={3} className="p-0">
                      <button
                        onClick={() =>
                          setExpandedError(expandedError === log.id ? null : log.id)
                        }
                        className="w-full text-left py-2.5 flex items-start gap-0 hover:bg-gray-700/30 transition px-1 rounded"
                      >
                        <span className="pr-4 text-gray-400 whitespace-nowrap min-w-[140px]">
                          {log.createdAt
                            ? new Date(log.createdAt).toLocaleString()
                            : "Unknown"}
                        </span>
                        <span className="pr-4 text-gray-300 font-mono text-xs whitespace-nowrap min-w-[180px]">
                          {log.endpoint || "—"}
                        </span>
                        <span className="text-red-400 truncate flex-1">
                          {log.error}
                        </span>
                      </button>
                      {expandedError === log.id && (
                        <div className="px-4 pb-3 space-y-2">
                          {log.sessionId && (
                            <div>
                              <span className="text-gray-500 text-xs">Session ID: </span>
                              <span className="text-gray-400 font-mono text-xs">
                                {log.sessionId}
                              </span>
                            </div>
                          )}
                          {log.stack && (
                            <pre className="text-xs text-gray-500 bg-gray-900 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap">
                              {log.stack}
                            </pre>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Clear Errors Confirmation Modal */}
      {showClearErrorsModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-md mx-4">
            <h3 className="text-lg font-semibold text-gray-100 mb-3">Clear All Error Logs?</h3>
            <p className="text-gray-400 text-sm mb-6">
              This will permanently delete all {stats.errorLogs.length} error log entries. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowClearErrorsModal(false)}
                className="px-4 py-2 rounded-lg text-gray-300 text-sm hover:bg-gray-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleClearErrors}
                disabled={clearingErrors}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition disabled:opacity-50"
              >
                {clearingErrors ? "Clearing..." : "Clear All"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Question Themes */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-gray-100 mb-4">
          Top Question Themes
        </h3>
        {themeChartData.length === 0 ? (
          <p className="text-gray-500">No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={themeChartData.length * 36 + 20}>
            <BarChart
              data={themeChartData}
              layout="vertical"
              margin={{ left: 10, right: 30 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: "#9ca3af", fontSize: 12 }}
                stroke="#4b5563"
              />
              <YAxis
                type="category"
                dataKey="question"
                width={200}
                tick={{ fill: "#d1d5db", fontSize: 12 }}
                stroke="#4b5563"
              />
              <Tooltip {...darkTooltipStyle} />
              <Bar dataKey="count" fill={ACCENT} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Geography */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-gray-100 mb-4">
          User Geography
        </h3>
        {stats.geography.length === 0 ? (
          <p className="text-gray-500">No data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 text-gray-400 font-medium">
                    Location
                  </th>
                  <th className="text-right py-2 text-gray-400 font-medium">
                    Sessions
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.geography.map((g, i) => (
                  <tr
                    key={i}
                    className="border-b border-gray-700/50 last:border-0"
                  >
                    <td className="py-2 text-gray-200">{g.location}</td>
                    <td className="py-2 text-right text-gray-300">{g.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Messages by Hour & Conversation Depth */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-gray-100 mb-4">
            Messages by Hour
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={stats.messagesByHour}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis
                dataKey="hour"
                tick={{ fontSize: 11, fill: "#9ca3af" }}
                interval={2}
                stroke="#4b5563"
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#9ca3af" }}
                stroke="#4b5563"
              />
              <Tooltip {...darkTooltipStyle} />
              <Bar dataKey="count" fill={ACCENT} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-gray-100 mb-4">
            Conversation Depth
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={stats.conversationDepth}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis
                dataKey="range"
                tick={{ fontSize: 12, fill: "#9ca3af" }}
                stroke="#4b5563"
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#9ca3af" }}
                stroke="#4b5563"
              />
              <Tooltip {...darkTooltipStyle} />
              <Bar dataKey="count" fill={ACCENT} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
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
            ) : (
              <>
                <h3 className="text-lg font-semibold text-gray-100 mb-4">Add to FAQ</h3>
                <div className="mb-4">
                  <label className="text-sm text-gray-400 mb-1 block">User&apos;s Question</label>
                  <div className="bg-gray-900 rounded-lg px-3 py-2 text-sm text-gray-300">
                    {faqQuestion || "Unknown question"}
                  </div>
                </div>
                <div className="mb-5">
                  <label className="text-sm text-gray-400 mb-1 block">Answer</label>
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
                    onClick={handleFaqSubmit}
                    disabled={faqSaving || !faqAnswer.trim()}
                    className="px-4 py-2 rounded-lg text-white text-sm font-medium transition disabled:opacity-50"
                    style={{ background: ACCENT }}
                  >
                    {faqSaving ? "Publishing..." : "Add & Publish"}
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
