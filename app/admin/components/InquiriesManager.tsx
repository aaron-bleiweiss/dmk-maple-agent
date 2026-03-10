"use client";

import { useState, useEffect, useCallback, useRef } from "react";

const ACCENT = "#275B4E";

interface Inquiry {
  id: string;
  name: string;
  email: string;
  message: string;
  sessionId: string;
  source: string;
  type: string;
  autoTags: string[];
  conversationContext: string;
  createdAt: string | null;
  status: string;
  notes: string;
}

type StatusFilter = "all" | "new" | "contacted" | "closed";

const TAG_COLORS: Record<string, string> = {
  "potential-lead": "bg-green-500/20 text-green-300 border-green-500/30",
  "support-request": "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  "complaint": "bg-red-500/20 text-red-300 border-red-500/30",
  "general-inquiry": "bg-blue-500/20 text-blue-300 border-blue-500/30",
  "product-inquiry": "bg-gray-600/30 text-gray-300 border-gray-500/30",
  "treatment-inquiry": "bg-gray-600/30 text-gray-300 border-gray-500/30",
  "clinic-search": "bg-gray-600/30 text-gray-300 border-gray-500/30",
  "certification-inquiry": "bg-gray-600/30 text-gray-300 border-gray-500/30",
  "pricing-question": "bg-gray-600/30 text-gray-300 border-gray-500/30",
};

const ALL_TAGS = [
  "potential-lead",
  "support-request",
  "product-inquiry",
  "treatment-inquiry",
  "clinic-search",
  "certification-inquiry",
  "pricing-question",
  "complaint",
  "general-inquiry",
];

function exportInquiriesCSV(inquiries: Inquiry[]) {
  const header = "Name,Email,Message,Source,Tags,Date,Status,Notes";
  const rows = inquiries.map(
    (i) =>
      `"${(i.name || "").replace(/"/g, '""')}","${i.email}","${(i.message || "").replace(/"/g, '""')}","${i.source}","${(i.autoTags || []).join("; ")}","${i.createdAt ? new Date(i.createdAt).toLocaleString() : ""}","${i.status}","${(i.notes || "").replace(/"/g, '""')}"`
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `dmk-inquiries-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function InquiriesManager({ idToken }: { idToken: string }) {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [expandedNotes, setExpandedNotes] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState<string>("");
  const [editingTagsId, setEditingTagsId] = useState<string | null>(null);
  const tagDropdownRef = useRef<HTMLDivElement>(null);

  // Close tag dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (tagDropdownRef.current && !tagDropdownRef.current.contains(e.target as Node)) {
        setEditingTagsId(null);
      }
    }
    if (editingTagsId) {
      document.addEventListener("mousedown", handleClick);
      return () => document.removeEventListener("mousedown", handleClick);
    }
  }, [editingTagsId]);

  const fetchInquiries = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (tagFilter !== "all") params.set("tag", tagFilter);
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/admin/inquiries${qs}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries(data.inquiries || []);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [idToken, filter, tagFilter]);

  useEffect(() => {
    setLoading(true);
    fetchInquiries();
  }, [fetchInquiries]);

  async function updateInquiry(inquiryId: string, updates: { status?: string; notes?: string; tags?: string[] }) {
    try {
      const res = await fetch("/api/admin/inquiries/update", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ inquiryId, ...updates }),
      });
      if (res.ok) {
        setInquiries((prev) =>
          prev.map((i) => {
            if (i.id !== inquiryId) return i;
            const updated = { ...i };
            if (updates.status) updated.status = updates.status;
            if (updates.notes !== undefined) updated.notes = updates.notes;
            if (updates.tags) updated.autoTags = updates.tags;
            return updated;
          })
        );
      }
    } catch {
      // silently fail
    }
  }

  function toggleTag(inquiryId: string, tag: string) {
    const inquiry = inquiries.find((i) => i.id === inquiryId);
    if (!inquiry) return;
    const current = inquiry.autoTags || [];
    const updated = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    updateInquiry(inquiryId, { tags: updated });
  }

  const stats = {
    total: inquiries.length,
    new: inquiries.filter((i) => i.status === "new").length,
    contacted: inquiries.filter((i) => i.status === "contacted").length,
    closed: inquiries.filter((i) => i.status === "closed").length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-lg">Loading inquiries...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <p className="text-sm text-gray-400 mb-1">Total Inquiries</p>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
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
          <span className="text-gray-600 mx-1">|</span>
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-[#275B4E]"
          >
            <option value="all">All tags</option>
            {ALL_TAGS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() => exportInquiriesCSV(inquiries)}
          disabled={inquiries.length === 0}
          className="text-sm px-3 py-1.5 rounded-lg font-medium text-white transition disabled:opacity-50"
          style={{ background: ACCENT }}
        >
          Export CSV
        </button>
      </div>

      {/* Table */}
      <div className={`bg-gray-800 border border-gray-700 rounded-xl ${editingTagsId ? "" : "overflow-hidden"}`}>
        {inquiries.length === 0 ? (
          <p className="text-gray-500 text-center py-12">No inquiries found.</p>
        ) : (
          <div className={editingTagsId ? "" : "overflow-x-auto"}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Name</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Email</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Message</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Tags</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Date</th>
                  <th className="text-left py-3 px-4 text-gray-400 font-medium">Status</th>
                  <th className="py-3 px-4 text-gray-400 font-medium w-20">Notes</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.map((inquiry) => (
                  <tr key={inquiry.id} className="border-b border-gray-700/50 last:border-0">
                    <td className="py-3 px-4 text-gray-200">{inquiry.name || "—"}</td>
                    <td className="py-3 px-4 text-gray-300">{inquiry.email}</td>
                    <td className="py-3 px-4 text-gray-400 max-w-[200px] truncate">
                      {inquiry.message || "—"}
                    </td>
                    <td className="py-3 px-4 relative">
                      <button
                        onClick={() => setEditingTagsId(editingTagsId === inquiry.id ? null : inquiry.id)}
                        className="flex flex-wrap gap-1 cursor-pointer hover:opacity-80 transition min-w-[60px]"
                      >
                        {(inquiry.autoTags || []).length > 0 ? (
                          (inquiry.autoTags || []).map((tag) => (
                            <span
                              key={tag}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${TAG_COLORS[tag] || "bg-gray-600/30 text-gray-300 border-gray-500/30"}`}
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] text-gray-500">+ Add tags</span>
                        )}
                      </button>
                      {editingTagsId === inquiry.id && (
                        <div
                          ref={tagDropdownRef}
                          className="absolute z-50 top-full left-4 mt-1 bg-gray-800 border border-gray-600 rounded-lg shadow-xl p-2 w-52"
                        >
                          {ALL_TAGS.map((tag) => (
                            <label
                              key={tag}
                              className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-700/50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={(inquiry.autoTags || []).includes(tag)}
                                onChange={() => toggleTag(inquiry.id, tag)}
                                className="rounded border-gray-500 text-[#275B4E] focus:ring-[#275B4E] bg-gray-700"
                              />
                              <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${TAG_COLORS[tag] || "bg-gray-600/30 text-gray-300 border-gray-500/30"}`}>
                                {tag}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-gray-400 whitespace-nowrap">
                      {inquiry.createdAt ? new Date(inquiry.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={inquiry.status}
                        onChange={(e) => updateInquiry(inquiry.id, { status: e.target.value })}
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
                          if (expandedNotes === inquiry.id) {
                            setExpandedNotes(null);
                          } else {
                            setExpandedNotes(inquiry.id);
                            setEditingNotes(inquiry.notes || "");
                          }
                        }}
                        className="text-xs px-2 py-1 rounded border border-gray-600 text-gray-400 hover:text-gray-200 hover:border-gray-400 transition"
                      >
                        {inquiry.notes ? "View" : "Add"}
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
            Notes for {inquiries.find((i) => i.id === expandedNotes)?.email}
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
                updateInquiry(expandedNotes, { notes: editingNotes });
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
