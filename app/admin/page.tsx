"use client";

import { useState, useEffect } from "react";
import AdminDashboard from "./components/AdminDashboard";
import KnowledgeBaseEditor from "./components/KnowledgeBaseEditor";

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<"dashboard" | "knowledge-base">("dashboard");

  // Check if already authenticated (cookie exists)
  useEffect(() => {
    fetch("/api/admin/stats")
      .then((res) => {
        if (res.ok) setAuthenticated(true);
      })
      .finally(() => setChecking(false));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError("Invalid password");
        return;
      }
      setAuthenticated(true);
    } catch {
      setError("Failed to authenticate");
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <p className="text-gray-400">Loading...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <form
          onSubmit={handleLogin}
          className="bg-gray-800 border border-gray-700 p-8 rounded-xl shadow-lg w-full max-w-sm"
        >
          <h1 className="text-xl font-bold mb-6 text-center text-gray-100">
            Admin Dashboard
          </h1>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg mb-4 text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
            autoFocus
          />
          {error && (
            <p className="text-red-400 text-sm mb-4 text-center">{error}</p>
          )}
          <button
            type="submit"
            className="w-full bg-[#275B4E] text-white py-2 rounded-lg hover:bg-[#1e4a3f] transition"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  const tabs = [
    { key: "dashboard" as const, label: "Dashboard" },
    { key: "knowledge-base" as const, label: "Knowledge Base" },
  ];

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-100 mb-6">
          DMK Chat Admin
        </h1>
        <div className="flex gap-1 mb-6 bg-gray-900 rounded-lg p-1 w-fit">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition ${
                activeTab === tab.key
                  ? "bg-gray-800 text-gray-100"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {activeTab === "dashboard" ? <AdminDashboard /> : <KnowledgeBaseEditor />}
      </div>
    </div>
  );
}
