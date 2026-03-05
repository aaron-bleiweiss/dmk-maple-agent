"use client";

import { useEffect, useState, useCallback } from "react";

interface Version {
  id: string;
  savedAt: string | null;
  savedBy: string;
  contentPreview: string;
}

const ACCENT = "#275B4E";

export default function KnowledgeBaseEditor({ idToken }: { idToken: string }) {
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [lastModified, setLastModified] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<{ id: string; content: string; savedAt: string | null } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const isDirty = content !== savedContent;

  const loadContent = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/knowledge-base", {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      setContent(data.content);
      setSavedContent(data.content);
      setLastModified(data.lastModified);
    } catch {
      setErrorMsg("Failed to load knowledge base content.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  // Auto-dismiss toasts
  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => setSuccessMsg(""), 4000);
      return () => clearTimeout(t);
    }
  }, [successMsg]);

  useEffect(() => {
    if (errorMsg && !loading) {
      const t = setTimeout(() => setErrorMsg(""), 4000);
      return () => clearTimeout(t);
    }
  }, [errorMsg, loading]);

  async function handleSave() {
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch("/api/admin/knowledge-base", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      setSavedContent(content);
      setLastModified(data.lastModified);

      if (data.warning) {
        setSuccessMsg("Content saved. " + data.warning);
      } else {
        setSuccessMsg("Knowledge base updated successfully. Changes will take effect in new conversations.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save knowledge base.");
    } finally {
      setSaving(false);
    }
  }

  async function handleShowVersions() {
    setShowVersionHistory(true);
    setLoadingVersions(true);
    setPreviewVersion(null);
    try {
      const res = await fetch("/api/admin/knowledge-base/versions", {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) throw new Error("Failed to load versions");
      const data = await res.json();
      setVersions(data.versions);
    } catch {
      setVersions([]);
    } finally {
      setLoadingVersions(false);
    }
  }

  async function handlePreviewVersion(version: Version) {
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/admin/knowledge-base/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ versionId: version.id }),
      });
      if (!res.ok) throw new Error("Failed to load version");
      const data = await res.json();
      setPreviewVersion({ id: version.id, content: data.content, savedAt: version.savedAt });
    } catch {
      setErrorMsg("Failed to load version content.");
    } finally {
      setLoadingPreview(false);
    }
  }

  function handleRestore() {
    if (previewVersion) {
      setContent(previewVersion.content);
      setShowVersionHistory(false);
      setPreviewVersion(null);
    }
  }

  const lineCount = content.split("\n").length;
  const charCount = content.length;
  const isOverSize = charCount > 50_000;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-lg">Loading knowledge base...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          {lastModified && (
            <p className="text-sm text-gray-400">
              Last updated: {new Date(lastModified).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setContent(savedContent);
            }}
            disabled={!isDirty}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-600 text-gray-300 hover:bg-gray-700 transition disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Discard Changes
          </button>
          <button
            onClick={handleShowVersions}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-600 text-gray-300 hover:bg-gray-700 transition"
          >
            Version History
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !isDirty}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition disabled:opacity-50 flex items-center gap-2"
            style={{ background: ACCENT }}
          >
            {saving && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            {saving ? "Publishing..." : "Save & Publish"}
          </button>
        </div>
      </div>

      {/* Size warning */}
      {isOverSize && (
        <div className="bg-yellow-900/30 border border-yellow-700 rounded-xl p-4 text-yellow-300 text-sm">
          Warning: Knowledge base is over 50KB. This may impact response speed.
        </div>
      )}

      {/* Editor */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full min-h-[500px] bg-gray-900 text-gray-100 font-mono text-sm p-4 resize-y focus:outline-none border-none"
          spellCheck={false}
        />
        <div className="px-4 py-2 border-t border-gray-700 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            {charCount.toLocaleString()} characters &middot; {lineCount.toLocaleString()} lines
          </p>
          {isDirty && (
            <p className="text-xs text-yellow-500">Unsaved changes</p>
          )}
        </div>
      </div>

      {/* Success/Error Toast */}
      {successMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-green-900/90 border border-green-700 text-green-200 text-sm rounded-xl px-5 py-3 shadow-lg max-w-md">
          {successMsg}
        </div>
      )}
      {errorMsg && !loading && (
        <div className="fixed bottom-6 right-6 z-50 bg-red-900/90 border border-red-700 text-red-200 text-sm rounded-xl px-5 py-3 shadow-lg max-w-md">
          {errorMsg}
        </div>
      )}

      {/* Version History Modal */}
      {showVersionHistory && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-3xl mx-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-gray-700">
              <h3 className="text-lg font-semibold text-gray-100">Version History</h3>
              <button
                onClick={() => { setShowVersionHistory(false); setPreviewVersion(null); }}
                className="text-gray-400 hover:text-gray-200 transition"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-hidden flex">
              {/* Version list */}
              <div className="w-1/3 border-r border-gray-700 overflow-y-auto">
                {loadingVersions ? (
                  <p className="text-gray-400 text-sm p-4">Loading...</p>
                ) : versions.length === 0 ? (
                  <p className="text-gray-500 text-sm p-4">No previous versions.</p>
                ) : (
                  <div className="divide-y divide-gray-700">
                    {versions.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => handlePreviewVersion(v)}
                        className={`w-full text-left p-3 hover:bg-gray-700/50 transition ${
                          previewVersion?.id === v.id ? "bg-gray-700/50" : ""
                        }`}
                      >
                        <p className="text-sm text-gray-200">
                          {v.savedAt ? new Date(v.savedAt).toLocaleString() : "Unknown date"}
                        </p>
                        <p className="text-xs text-gray-500 mt-1 truncate">
                          {v.contentPreview}...
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Preview */}
              <div className="w-2/3 flex flex-col overflow-hidden">
                {loadingPreview ? (
                  <div className="flex-1 flex items-center justify-center">
                    <p className="text-gray-400 text-sm">Loading version...</p>
                  </div>
                ) : previewVersion ? (
                  <>
                    <div className="flex-1 overflow-y-auto p-4">
                      <pre className="text-xs text-gray-300 font-mono whitespace-pre-wrap">
                        {previewVersion.content}
                      </pre>
                    </div>
                    <div className="p-4 border-t border-gray-700 flex justify-end">
                      <button
                        onClick={handleRestore}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-white transition"
                        style={{ background: ACCENT }}
                      >
                        Restore this version
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center">
                    <p className="text-gray-500 text-sm">Select a version to preview</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
