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

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [showResolved, setShowResolved] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);

  async function handleResolve(messageId: string) {
    setResolving(messageId);
    try {
      const res = await fetch("/api/admin/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((res) => {
        if (res.status === 401) throw new Error("Unauthorized");
        if (!res.ok) throw new Error("Failed to load");
        return res.json();
      })
      .then(setStats)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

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
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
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
                  <th className="py-2 w-10" />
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
    </div>
  );
}
