"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface Feedback {
  _id: string;
  title: string;
  description: string;
  category: string;
  status: "New" | "In Review" | "Resolved";
  submitterName?: string;
  submitterEmail?: string;
  ai_category?: string;
  ai_sentiment?: "Positive" | "Neutral" | "Negative";
  ai_priority?: number;
  ai_summary?: string;
  ai_tags?: string[];
  ai_processed: boolean;
  createdAt: string;
}

interface Stats {
  totalFeedback: number;
  openItems: number;
  avgPriority: number;
  mostCommonTag: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const SENTIMENT_STYLES: Record<string, string> = {
  Positive: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40",
  Negative: "bg-red-500/20 text-red-300 border border-red-500/40",
  Neutral: "bg-slate-500/20 text-slate-300 border border-slate-500/40",
};

const STATUS_STYLES: Record<string, string> = {
  New: "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30",
  "In Review": "bg-amber-500/20 text-amber-300 border border-amber-400/30",
  Resolved: "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30",
};

export default function Dashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Filters, sort, search, page
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Weekly AI summary
  const [summary, setSummary] = useState("");
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);

  const showToast = (msg: string, type: "success" | "error") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Login ──────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setIsLoggingIn(true);
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (data.success) {
        const jwt = data.data?.token;
        setToken(jwt);
        localStorage.setItem("feedpulse_token", jwt);
      } else {
        setLoginError(data.error || "Invalid credentials.");
      }
    } catch {
      setLoginError("Server error. Is the backend running?");
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Restore token from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("feedpulse_token");
    if (saved) setToken(saved);
  }, []);

  const handleLogout = () => {
    setToken(null);
    localStorage.removeItem("feedpulse_token");
  };

  // ── Fetch Feedback ─────────────────────────────────────
  const fetchFeedbacks = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterCategory !== "All") params.set("category", filterCategory);
      if (filterStatus !== "All") params.set("status", filterStatus);
      if (sortBy) params.set("sort", sortBy);
      if (search.trim()) params.set("search", search.trim());
      params.set("page", String(page));
      params.set("limit", "10");

      const res = await fetch(`${API}/api/feedback?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) { handleLogout(); return; }

      const data = await res.json();
      if (data.success) {
        setFeedbacks(data.data);
        setStats(data.stats);
        setPagination(data.pagination);
      }
    } catch {
      showToast("Failed to fetch feedback.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [token, filterCategory, filterStatus, sortBy, search, page]);

  useEffect(() => { fetchFeedbacks(); }, [fetchFeedbacks]);

  // ── Status Update ──────────────────────────────────────
  const handleStatusUpdate = async (id: string, newStatus: string) => {
    try {
      const res = await fetch(`${API}/api/feedback/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("Status updated!", "success");
        fetchFeedbacks();
      } else {
        showToast("Update failed.", "error");
      }
    } catch {
      showToast("Network error.", "error");
    }
  };

  // ── Delete ─────────────────────────────────────────────
  const handleDelete = async (id: string) => {
    if (!confirm("Delete this feedback permanently?")) return;
    try {
      const res = await fetch(`${API}/api/feedback/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        showToast("Feedback deleted.", "success");
        fetchFeedbacks();
      }
    } catch {
      showToast("Delete failed.", "error");
    }
  };

  // ── Re-analyse ─────────────────────────────────────────
  const handleReAnalyze = async (id: string) => {
    try {
      const res = await fetch(`${API}/api/feedback/${id}/reanalyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        showToast("AI re-analysis complete!", "success");
        fetchFeedbacks();
      } else {
        showToast("Re-analysis failed.", "error");
      }
    } catch {
      showToast("Network error.", "error");
    }
  };

  // ── Weekly Summary ─────────────────────────────────────
  const fetchSummary = async () => {
    setIsSummaryLoading(true);
    try {
      const res = await fetch(`${API}/api/feedback/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setSummary(data.data?.summary || "No summary available.");
    } catch {
      setSummary("Failed to generate summary.");
    } finally {
      setIsSummaryLoading(false);
    }
  };

  // ── Login Screen ───────────────────────────────────────
  if (!token) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex flex-col items-center justify-center px-4">
        <Link href="/" className="flex items-center gap-2 mb-10">
          <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center text-white font-bold">F</div>
          <span className="text-white text-xl font-semibold">FeedPulse</span>
        </Link>

        <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-sm shadow-2xl">
          <h1 className="text-2xl font-bold text-white mb-1">Admin Login</h1>
          <p className="text-slate-400 text-sm mb-8">Sign in to access the dashboard</p>

          {loginError && (
            <div className="mb-5 p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-sm">{loginError}</div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Email</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@feedpulse.com"
                required
                className="w-full bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Password</label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password…"
                required
                className="w-full bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
              />
            </div>
            <button
              id="login-submit"
              type="submit"
              disabled={isLoggingIn}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
            >
              {isLoggingIn ? (
                <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Signing in…</>
              ) : "Sign In"}
            </button>
          </form>
          <p className="text-slate-600 text-xs text-center mt-4">Hint: admin@feedpulse.com / admin123</p>
        </div>
      </main>
    );
  }

  // ── Dashboard Screen ───────────────────────────────────
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-5 right-5 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-medium transition-all ${
          toast.type === "success" ? "bg-emerald-500 text-white" : "bg-red-500 text-white"
        }`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-white/10 px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center font-bold text-sm">F</div>
          <div>
            <h1 className="text-lg font-bold leading-none">FeedPulse Dashboard</h1>
            <p className="text-slate-500 text-xs">AI-Powered Product Insights</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm text-slate-400 hover:text-white transition border border-white/10 rounded-lg px-3 py-1.5">
            ← Submit Form
          </Link>
          <button
            id="btn-weekly-summary"
            onClick={fetchSummary}
            disabled={isSummaryLoading}
            className="text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 rounded-lg px-3 py-1.5 transition"
          >
            {isSummaryLoading ? "Generating…" : "🤖 Weekly Summary"}
          </button>
          <button
            id="btn-logout"
            onClick={handleLogout}
            className="text-sm text-slate-400 hover:text-red-400 transition border border-white/10 rounded-lg px-3 py-1.5"
          >
            Logout
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">

        {/* AI Weekly Summary Banner */}
        {summary && (
          <div className="p-5 rounded-2xl bg-indigo-500/10 border border-indigo-400/30">
            <p className="text-indigo-300 font-semibold text-sm mb-1">🤖 AI Weekly Summary — Top Themes</p>
            <p className="text-slate-300 text-sm leading-relaxed">{summary}</p>
          </div>
        )}

        {/* Stats Bar (Requirement 3.8) */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Total Feedback", value: stats.totalFeedback, icon: "📬" },
              { label: "Open Items", value: stats.openItems, icon: "🔓" },
              { label: "Avg Priority", value: `${stats.avgPriority}/10`, icon: "⚡" },
              { label: "Top Tag", value: stats.mostCommonTag, icon: "🏷️" },
            ].map((s) => (
              <div key={s.label} className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <p className="text-slate-400 text-xs mb-1">{s.icon} {s.label}</p>
                <p className="text-white font-bold text-xl">{s.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Filters + Search + Sort (Req 3.3, 3.4, 3.6, 3.7) */}
        <div className="flex flex-wrap gap-3 items-center">
          <input
            id="search-input"
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="🔍 Search title or summary…"
            className="bg-white/5 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-w-[220px] transition"
          />

          <select
            id="filter-category"
            value={filterCategory}
            onChange={(e) => { setFilterCategory(e.target.value); setPage(1); }}
            className="bg-slate-800 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Categories</option>
            <option value="Bug">🐛 Bug</option>
            <option value="Feature Request">✨ Feature Request</option>
            <option value="Improvement">🔧 Improvement</option>
            <option value="Other">💬 Other</option>
          </select>

          <select
            id="filter-status"
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
            className="bg-slate-800 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Statuses</option>
            <option value="New">New</option>
            <option value="In Review">In Review</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            id="sort-by"
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
            className="bg-slate-800 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="newest">↓ Newest First</option>
            <option value="oldest">↑ Oldest First</option>
            <option value="priority">⚡ Priority (High → Low)</option>
            <option value="sentiment">😊 Sentiment</option>
          </select>

          <button
            id="btn-refresh"
            onClick={fetchFeedbacks}
            className="ml-auto text-sm border border-white/15 rounded-xl px-4 py-2.5 text-slate-300 hover:text-white hover:border-white/30 transition"
          >
            ↺ Refresh
          </button>
        </div>

        {/* Table */}
        <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left">
                  <th className="px-5 py-4 text-slate-400 font-medium">Title</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Category</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Sentiment</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Priority</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Date</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Status</th>
                  <th className="px-5 py-4 text-slate-400 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-500">Loading feedback…</td></tr>
                ) : feedbacks.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-500">No feedback found. Try a different filter.</td></tr>
                ) : (
                  feedbacks.map((item) => (
                    <tr key={item._id} className="border-b border-white/5 hover:bg-white/5 transition group">
                      {/* Title */}
                      <td className="px-5 py-4 max-w-[220px]">
                        <p className="font-medium text-white truncate" title={item.title}>{item.title}</p>
                        {item.ai_summary && (
                          <p className="text-slate-500 text-xs truncate mt-0.5" title={item.ai_summary}>{item.ai_summary}</p>
                        )}
                        {item.ai_tags && item.ai_tags.length > 0 && (
                          <div className="flex gap-1 mt-1 flex-wrap">
                            {item.ai_tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px]">{tag}</span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="px-5 py-4">
                        <span className="text-slate-300 text-xs">{item.category}</span>
                      </td>

                      {/* Sentiment badge (Requirement 2.4) */}
                      <td className="px-5 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${SENTIMENT_STYLES[item.ai_sentiment || "Neutral"] || SENTIMENT_STYLES.Neutral}`}>
                          {item.ai_sentiment || "Pending"}
                        </span>
                      </td>

                      {/* Priority */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold text-base ${
                            (item.ai_priority || 0) >= 8 ? "text-red-400" :
                            (item.ai_priority || 0) >= 5 ? "text-amber-400" : "text-emerald-400"
                          }`}>{item.ai_priority ?? "—"}</span>
                          <span className="text-slate-600 text-xs">/10</span>
                        </div>
                      </td>

                      {/* Date */}
                      <td className="px-5 py-4 text-slate-400 text-xs whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>

                      {/* Status dropdown (Requirement 3.5) */}
                      <td className="px-5 py-4">
                        <select
                          value={item.status}
                          onChange={(e) => handleStatusUpdate(item._id, e.target.value)}
                          className={`text-xs rounded-lg px-2.5 py-1.5 border font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-transparent cursor-pointer ${
                            STATUS_STYLES[item.status]
                          }`}
                        >
                          <option value="New" className="bg-slate-900">New</option>
                          <option value="In Review" className="bg-slate-900">In Review</option>
                          <option value="Resolved" className="bg-slate-900">Resolved</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition">
                          <button
                            title="Re-run AI Analysis"
                            onClick={() => handleReAnalyze(item._id)}
                            className="text-indigo-400 hover:text-indigo-300 text-xs border border-indigo-400/30 rounded-lg px-2 py-1 transition"
                          >
                            🤖
                          </button>
                          <button
                            title="Delete"
                            onClick={() => handleDelete(item._id)}
                            className="text-red-400 hover:text-red-300 text-xs border border-red-400/30 rounded-lg px-2 py-1 transition"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination (Requirement 3.9) */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm text-slate-400">
            <span>Showing {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} items</span>
            <div className="flex gap-2">
              <button
                id="btn-prev-page"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={pagination.page <= 1}
                className="px-3 py-1.5 rounded-lg border border-white/10 disabled:opacity-30 hover:border-white/30 transition"
              >
                ← Prev
              </button>
              {Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
                .filter((p) => Math.abs(p - pagination.page) <= 2)
                .map((p) => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`px-3 py-1.5 rounded-lg border transition ${
                      p === pagination.page
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "border-white/10 hover:border-white/30"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              <button
                id="btn-next-page"
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={pagination.page >= pagination.totalPages}
                className="px-3 py-1.5 rounded-lg border border-white/10 disabled:opacity-30 hover:border-white/30 transition"
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}