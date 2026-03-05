"use client";

import { useEffect, useState } from "react";

const ACCENT = "#275B4E";

interface AdminUser {
  id: string;
  email: string;
  role: string;
  addedBy: string;
  addedAt: string | null;
}

interface UserManagementProps {
  idToken: string;
  currentUserEmail: string;
}

export default function UserManagement({
  idToken,
  currentUserEmail,
}: UserManagementProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<AdminUser | null>(null);
  const [copied, setCopied] = useState(false);

  async function loadUsers() {
    try {
      const res = await fetch("/api/admin/users", {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) throw new Error("Failed to load users");
      const data = await res.json();
      setUsers(data.users);
    } catch {
      setError("Failed to load admin users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-dismiss toasts
  useEffect(() => {
    if (success) {
      const t = setTimeout(() => setSuccess(""), 6000);
      return () => clearTimeout(t);
    }
  }, [success]);

  useEffect(() => {
    if (error && !loading) {
      const t = setTimeout(() => setError(""), 6000);
      return () => clearTimeout(t);
    }
  }, [error, loading]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    setInviting(true);
    setError("");
    setSuccess("");
    setResetLink(null);

    try {
      const res = await fetch("/api/admin/users/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to invite admin");
        return;
      }

      setResetLink(data.resetLink);
      setSuccess(
        `Invitation sent to ${inviteEmail.trim()}. Share the password reset link below.`
      );
      setInviteEmail("");
      await loadUsers();
    } catch {
      setError("Failed to invite admin.");
    } finally {
      setInviting(false);
    }
  }

  async function handleRemove(user: AdminUser) {
    setRemoving(user.id);
    setError("");

    try {
      const res = await fetch("/api/admin/users/remove", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: user.email }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to remove admin");
        return;
      }

      setSuccess(`${user.email} has been removed as admin.`);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
    } catch {
      setError("Failed to remove admin.");
    } finally {
      setRemoving(null);
      setConfirmRemove(null);
    }
  }

  async function handleCopyLink() {
    if (!resetLink) return;
    await navigator.clipboard.writeText(resetLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-lg">Loading users...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Invite Form */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-gray-100 mb-4">
          Invite Admin
        </h3>
        <form onSubmit={handleInvite} className="flex gap-3">
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Email address"
            className="flex-1 px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
          />
          <button
            type="submit"
            disabled={inviting || !inviteEmail.trim()}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition disabled:opacity-50 flex items-center gap-2"
            style={{ background: ACCENT }}
          >
            {inviting && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
            )}
            {inviting ? "Inviting..." : "Invite Admin"}
          </button>
        </form>

        {/* Reset Link */}
        {resetLink && (
          <div className="mt-4 bg-gray-900 border border-gray-600 rounded-lg p-4">
            <p className="text-sm text-gray-400 mb-2">
              Password reset link (share with the new admin):
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={resetLink}
                className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-gray-300 text-sm font-mono"
              />
              <button
                onClick={handleCopyLink}
                className="px-3 py-2 rounded-lg text-sm font-medium bg-gray-700 text-gray-300 hover:bg-gray-600 transition"
              >
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Admin Users List */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-gray-100 mb-4">
          Admin Users ({users.length})
        </h3>
        {users.length === 0 ? (
          <p className="text-gray-500">No admin users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Email
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Role
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Added By
                  </th>
                  <th className="text-left py-2 pr-4 text-gray-400 font-medium">
                    Added
                  </th>
                  <th className="py-2 w-20" />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-gray-700/50 last:border-0"
                  >
                    <td className="py-2.5 pr-4 text-gray-200">{user.email}</td>
                    <td className="py-2.5 pr-4 text-gray-400 capitalize">
                      {user.role}
                    </td>
                    <td className="py-2.5 pr-4 text-gray-400">
                      {user.addedBy}
                    </td>
                    <td className="py-2.5 pr-4 text-gray-400 whitespace-nowrap">
                      {user.addedAt
                        ? new Date(user.addedAt).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="py-2.5 text-right">
                      {user.email !== currentUserEmail && (
                        <button
                          onClick={() => setConfirmRemove(user)}
                          disabled={removing === user.id}
                          className="text-sm text-red-400 hover:text-red-300 transition disabled:opacity-50"
                        >
                          {removing === user.id ? "..." : "Remove"}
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

      {/* Remove Confirmation Modal */}
      {confirmRemove && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-md mx-4">
            <h3 className="text-lg font-semibold text-gray-100 mb-3">
              Remove Admin?
            </h3>
            <p className="text-gray-400 text-sm mb-6">
              Remove <strong className="text-gray-200">{confirmRemove.email}</strong> as admin? They
              will no longer be able to access the dashboard.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmRemove(null)}
                className="px-4 py-2 rounded-lg text-gray-300 text-sm hover:bg-gray-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRemove(confirmRemove)}
                disabled={removing === confirmRemove.id}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition disabled:opacity-50"
              >
                {removing === confirmRemove.id ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success/Error Toast */}
      {success && (
        <div className="fixed bottom-6 right-6 z-50 bg-green-900/90 border border-green-700 text-green-200 text-sm rounded-xl px-5 py-3 shadow-lg max-w-md">
          {success}
        </div>
      )}
      {error && !loading && (
        <div className="fixed bottom-6 right-6 z-50 bg-red-900/90 border border-red-700 text-red-200 text-sm rounded-xl px-5 py-3 shadow-lg max-w-md">
          {error}
        </div>
      )}
    </div>
  );
}
