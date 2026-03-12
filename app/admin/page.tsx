"use client";

import { useState, useEffect, useCallback } from "react";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from "firebase/auth";
import { getClientAuth } from "@/lib/firebase-client";
import AdminDashboard from "./components/AdminDashboard";
import KnowledgeBaseEditor from "./components/KnowledgeBaseEditor";
import ConversationViewer from "./components/ConversationViewer";
import UserManagement from "./components/UserManagement";
import InquiriesManager from "./components/InquiriesManager";

type Tab = "dashboard" | "knowledge-base" | "conversations" | "inquiries" | "users";

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [conversationRatingFilter, setConversationRatingFilter] = useState<string | undefined>(undefined);
  const [resetSent, setResetSent] = useState(false);

  const verifyAndSetAuth = useCallback(async (token: string) => {
    const res = await fetch("/api/admin/verify", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setIdToken(token);
      setUserEmail(data.email);
      setAuthenticated(true);
      return true;
    }
    return false;
  }, []);

  // Listen for Firebase auth state changes
  useEffect(() => {
    const auth = getClientAuth();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const token = await user.getIdToken();
          const verified = await verifyAndSetAuth(token);
          if (!verified) {
            await signOut(auth);
            setError("Not authorized as admin");
          }
        } catch {
          await signOut(auth);
        }
      }
      setChecking(false);
    });
    return unsub;
  }, [verifyAndSetAuth]);

  // Refresh token every 50 minutes
  useEffect(() => {
    if (!authenticated) return;
    const interval = setInterval(async () => {
      const auth = getClientAuth();
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken(true);
        setIdToken(token);
      }
    }, 50 * 60 * 1000);
    return () => clearInterval(interval);
  }, [authenticated]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const auth = getClientAuth();
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const token = await cred.user.getIdToken();
      const verified = await verifyAndSetAuth(token);
      if (!verified) {
        await signOut(auth);
        setError("Not authorized as admin");
      }
    } catch {
      setError("Invalid email or password");
    }
  }

  async function handleSignOut() {
    const auth = getClientAuth();
    await signOut(auth);
    setAuthenticated(false);
    setIdToken(null);
    setUserEmail(null);
    setEmail("");
    setPassword("");
  }

  async function handleForgotPassword() {
    if (!email) {
      setError("Enter your email first");
      return;
    }
    try {
      const auth = getClientAuth();
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
      setError("");
    } catch {
      setError("Failed to send reset email");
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
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg mb-3 text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
            autoFocus
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg mb-4 text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#275B4E]"
          />
          {error && (
            <p className="text-red-400 text-sm mb-4 text-center">{error}</p>
          )}
          {resetSent && (
            <p className="text-green-400 text-sm mb-4 text-center">
              Password reset email sent. Check your inbox.
            </p>
          )}
          <button
            type="submit"
            className="w-full bg-[#275B4E] text-white py-2 rounded-lg hover:bg-[#1e4a3f] transition"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={handleForgotPassword}
            className="w-full mt-3 text-sm text-gray-400 hover:text-gray-200 transition"
          >
            Forgot Password?
          </button>
        </form>
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "dashboard", label: "Dashboard" },
    { key: "knowledge-base", label: "Knowledge Base" },
    { key: "conversations", label: "Conversations" },
    { key: "inquiries", label: "Inquiries" },
    { key: "users", label: "Users" },
  ];

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-100">
            DMK Chat Admin
          </h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-400">{userEmail}</span>
            <button
              onClick={handleSignOut}
              className="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200 border border-gray-700 rounded-lg hover:border-gray-500 transition"
            >
              Sign Out
            </button>
          </div>
        </div>
        <div className="flex gap-1 mb-6 bg-gray-900 rounded-lg p-1 w-fit">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); if (tab.key !== "conversations") setConversationRatingFilter(undefined); }}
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
        {activeTab === "dashboard" && <AdminDashboard idToken={idToken!} onNavigateToConversations={(rating) => { setConversationRatingFilter(rating); setActiveTab("conversations"); }} />}
        {activeTab === "knowledge-base" && (
          <KnowledgeBaseEditor idToken={idToken!} />
        )}
        {activeTab === "conversations" && (
          <ConversationViewer idToken={idToken!} initialRatingFilter={conversationRatingFilter} />
        )}
        {activeTab === "inquiries" && (
          <InquiriesManager idToken={idToken!} />
        )}
        {activeTab === "users" && (
          <UserManagement idToken={idToken!} currentUserEmail={userEmail!} />
        )}
      </div>
    </div>
  );
}
