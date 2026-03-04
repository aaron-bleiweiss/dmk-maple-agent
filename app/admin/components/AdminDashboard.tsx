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

interface Stats {
  totalSessions: number;
  totalMessages: number;
  answerRate: number;
  uniqueIps: number;
  avgMessagesPerSession: number;
  chatVolumeOverTime: Array<{ date: string; count: number }>;
  flaggedQuestions: Array<{ question: string; timestamp: string }>;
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

const PIE_COLORS = ["#4A90D9", "#E74C3C"];

function StatCard({
  title,
  value,
}: {
  title: string;
  value: string | number;
}) {
  return (
    <div className="bg-white rounded-lg shadow p-5">
      <p className="text-sm text-gray-500 mb-1">{title}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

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
        <p className="text-gray-500 text-lg">Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-red-500 text-lg">{error}</p>
      </div>
    );
  }

  if (!stats) return null;

  const sortedFlagged = [...stats.flaggedQuestions].sort((a, b) => {
    const diff =
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    return sortOrder === "asc" ? diff : -diff;
  });

  const pieData = [
    { name: "Answered", value: stats.qualityBreakdown.answered },
    { name: "Flagged", value: stats.qualityBreakdown.flagged },
  ];

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard title="Total Sessions" value={stats.totalSessions} />
        <StatCard title="Total Messages" value={stats.totalMessages} />
        <StatCard
          title="Answer Rate"
          value={`${stats.answerRate.toFixed(1)}%`}
        />
        <StatCard title="Unique IPs" value={stats.uniqueIps} />
        <StatCard
          title="Avg Msgs/Session"
          value={stats.avgMessagesPerSession.toFixed(1)}
        />
      </div>

      {/* Chat Volume Over Time */}
      <div className="bg-white rounded-lg shadow p-5">
        <h3 className="text-lg font-semibold mb-4">
          Chat Volume (Last 30 Days)
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={stats.chatVolumeOverTime}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
              tickFormatter={(v) => v.slice(5)}
            />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="count"
              stroke="#4A90D9"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Flagged Questions */}
      <div className="bg-white rounded-lg shadow p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Flagged Questions</h3>
          <button
            onClick={() =>
              setSortOrder((o) => (o === "asc" ? "desc" : "asc"))
            }
            className="text-sm text-blue-600 hover:underline"
          >
            Sort {sortOrder === "desc" ? "↑ Oldest" : "↓ Newest"}
          </button>
        </div>
        {sortedFlagged.length === 0 ? (
          <p className="text-gray-500">No flagged questions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 pr-4">Question</th>
                  <th className="text-left py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {sortedFlagged.map((fq, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-2 pr-4">{fq.question}</td>
                    <td className="py-2 text-gray-500 whitespace-nowrap">
                      {fq.timestamp !== "Unknown"
                        ? new Date(fq.timestamp).toLocaleString()
                        : "Unknown"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top Question Themes */}
      <div className="bg-white rounded-lg shadow p-5">
        <h3 className="text-lg font-semibold mb-4">Top Question Themes</h3>
        {stats.topThemes.length === 0 ? (
          <p className="text-gray-500">No data yet.</p>
        ) : (
          <div className="space-y-2">
            {stats.topThemes.map((t, i) => (
              <div
                key={i}
                className="flex justify-between items-center py-1 border-b last:border-0"
              >
                <span className="text-sm truncate mr-4">{t.question}</span>
                <span className="text-sm font-medium text-gray-600 whitespace-nowrap">
                  {t.count}x
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Quality Breakdown */}
        <div className="bg-white rounded-lg shadow p-5">
          <h3 className="text-lg font-semibold mb-4">Response Quality</h3>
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
              >
                {pieData.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Cost Tracker */}
        <div className="bg-white rounded-lg shadow p-5">
          <h3 className="text-lg font-semibold mb-4">Cost Tracker</h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">Total Tokens</span>
              <span className="font-medium">
                {stats.costTracker.totalTokens.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Input Tokens</span>
              <span className="font-medium">
                {stats.costTracker.totalInputTokens.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Output Tokens</span>
              <span className="font-medium">
                {stats.costTracker.totalOutputTokens.toLocaleString()}
              </span>
            </div>
            <hr />
            <div className="flex justify-between">
              <span className="text-gray-500">Estimated Cost</span>
              <span className="font-bold text-green-700">
                ${stats.costTracker.estimatedCost.toFixed(4)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Avg Cost/Session</span>
              <span className="font-medium">
                ${stats.costTracker.avgCostPerSession.toFixed(4)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Geography */}
      <div className="bg-white rounded-lg shadow p-5">
        <h3 className="text-lg font-semibold mb-4">User Geography</h3>
        {stats.geography.length === 0 ? (
          <p className="text-gray-500">No data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Location</th>
                  <th className="text-right py-2">Sessions</th>
                </tr>
              </thead>
              <tbody>
                {stats.geography.map((g, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-2">{g.location}</td>
                    <td className="py-2 text-right">{g.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Messages by Hour & Conversation Depth */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-5">
          <h3 className="text-lg font-semibold mb-4">Messages by Hour</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={stats.messagesByHour}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="hour"
                tick={{ fontSize: 11 }}
                interval={2}
              />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#4A90D9" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-lg shadow p-5">
          <h3 className="text-lg font-semibold mb-4">Conversation Depth</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={stats.conversationDepth}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="range" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#6C5CE7" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
