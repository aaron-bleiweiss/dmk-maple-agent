"use client";

import { useState, useEffect, useCallback } from "react";

const ACCENT = "#275B4E";

interface Lead {
  id: string;
  email: string;
  name: string;
  message: string;
  sessionId: string;
  source: string;
  createdAt: string | null;
  status: string;
  notes: string;
}

type StatusFilter = "all" | "new" | "contacted" | "closed";

function exportLeadsCSV(leads: Lead[]) {
  const header = "Name,Email,Message,Source,Date,Status,Notes";
  const rows = leads.map(
    (l) =>
      `"${(l.name || "").replace(/"/g, '""')}","${l.email}","${(l.message || "").replace(/"/g, '""')}","${l.source}","${l.createdAt ? new Date(l.createdAt).toLocaleString() : ""}","${l.status}","${(l.notes || "").replace(/"/g, '""')}"`
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `dmk-leads-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LeadsManager({ idToken }: { idToken: string }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [expandedNotes, setExpandedNotes] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState<string>("");

  const fetchLeads = useCallback(async () => {
    try {
      const params = filter !== "all" ? `?status=${filter}` : "";
      const res = await fetch(`/api/admin/leads${params}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLeads(data.leads || []);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [idToken, filter]);

  useEffect(() => {
    setLoading(true);
    fetchLeads();
  }, [fetchLeads]);

  async function updateLead(leadId: string, updates: { status?: string; notes?: string }) {
    try {
      const res = await fetch("/api/admin/leads/update", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ leadId, ...updates }),
      });
      if (res.ok) {
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? { ...l, ...updates } : l))
        );
      }
    } catch {
      // silently fail
    }
  }

  const stats = {
    total: leads.length,
    new: leads.filter((l) => l.status === "new").length,
    contacted: leads.filter((l) => l.status === "contacted").length,
    closed: leads.filter((l) => l.status === "closed").length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-lg">Loading leads...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <p className="text-sm text-gray-400 mb-1">Total Leads</p>
          <p className="text-2xl font-bold text-gray-100">{stats.total}</p>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <p className="text-sm text-gray-400 mb-1">New</p>
          <p className="text-2xl font-bold text-blue-400">{stats.new}</p>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <p className="text-sm text-gray-400 mb-1">Contacted</p>
          <p className="text-2xl font-bold text-yellow-400">{stats.contacted}</p>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <p className="text-sm text-gray-400 mb-1">Closed</p>
          <p className="text-2xl font-bold text-green-400">{stats.closed}</p>
        </div>
      </div>

      {/* Filters + Export */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {(["all", "new", "contacted", "closed"] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                filter === s
                  ? "bg-gray-700 text-gray-100"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <button
          onClick={() => exportLeadsCSV(leads)}
          disabled={leads.length === 0}
          className="text-sm px-3 py-1.5 rounded-lg font-medium text-white transition disabled:opacity-50"
          style={{ background: ACCENT }}
        >
          Export CSV
        </button>
      </div>

      {/* Table */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
        {leads.length === 0 ? (
          <p className="text-gray-500 text-center py-12">No leads found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Name</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Email</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Message</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Date</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Status</th>
                  <th className="py-3 px-4 text-gray-400 font-medium w-20">Notes</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className="border-b border-gray-700/50 last:border-0">
                    <td className="py-3 px-4 text-gray-200">{lead.name || "—"}</td>
                    <td className="py-3 px-4 text-gray-300">{lead.email}</td>
                    <td className="py-3 px-4 text-gray-400 max-w-[200px] truncate">
                      {lead.message || "—"}
                    </td>
                    <td className="py-3 px-4 text-gray-400 whitespace-nowrap">
                      {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={lead.status}
                        onChange={(e) => updateLead(lead.id, { status: e.target.value })}
                        className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-xs text-gray-200 focus:outline-none focus:ring-1 focus:ring-[#275B4E]"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => {
                          if (expandedNotes === lead.id) {
                            setExpandedNotes(null);
                          } else {
                            setExpandedNotes(lead.id);
                            setEditingNotes(lead.notes || "");
                          }
                        }}
                        className="text-xs px-2 py-1 rounded border border-gray-600 text-gray-400 hover:text-gray-200 hover:border-gray-400 transition"
                      >
                        {lead.notes ? "View" : "Add"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Notes Expanded */}
      {expandedNotes && (
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <h4 className="text-sm font-medium text-gray-300 mb-2">
            Notes for {leads.find((l) => l.id === expandedNotes)?.email}
          </h4>
          <textarea
            value={editingNotes}
            onChange={(e) => setEditingNotes(e.target.value)}
            rows={3}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E] resize-none mb-3"
            placeholder="Add notes..."
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                updateLead(expandedNotes, { notes: editingNotes });
                setExpandedNotes(null);
              }}
              className="text-sm px-4 py-1.5 rounded-lg font-medium text-white transition"
              style={{ background: ACCENT }}
            >
              Save Notes
            </button>
            <button
              onClick={() => setExpandedNotes(null)}
              className="text-sm px-3 py-1.5 rounded-lg font-medium text-gray-400 hover:text-gray-200 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
