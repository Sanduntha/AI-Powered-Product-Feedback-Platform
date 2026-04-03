"use client";

import { useState, useRef } from "react";
import Link from "next/link";

const MAX_DESCRIPTION = 1000;
const MIN_DESCRIPTION = 20;

export default function Home() {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "",
    submitterName: "",
    submitterEmail: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const descRef = useRef<HTMLTextAreaElement>(null);

  const charCount = formData.description.length;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!formData.title.trim()) e.title = "Title is required.";
    else if (formData.title.trim().length > 120) e.title = "Title must be 120 characters or less.";
    if (formData.description.length < MIN_DESCRIPTION)
      e.description = `Description must be at least ${MIN_DESCRIPTION} characters (currently ${formData.description.length}).`;
    if (!formData.category) e.category = "Please select a category.";
    if (
      formData.submitterEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.submitterEmail)
    )
      e.submitterEmail = "Please enter a valid email address.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/feedback`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formData.title.trim(),
            description: formData.description,
            category: formData.category,
            submitterName: formData.submitterName.trim() || undefined,
            submitterEmail: formData.submitterEmail.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        setSubmitState("success");
        setFormData({ title: "", description: "", category: "", submitterName: "", submitterEmail: "" });
        setErrors({});
      } else {
        setSubmitState("error");
        setErrorMessage(data.error || "Something went wrong. Please try again.");
      }
    } catch {
      setSubmitState("error");
      setErrorMessage("Cannot reach the server. Please check your connection.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (submitState !== "idle") setSubmitState("idle");
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex flex-col">
      {/* ── Nav ── */}
      <nav className="flex items-center justify-between px-8 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center text-white font-bold text-sm">F</div>
          <span className="text-white font-semibold text-lg tracking-tight">FeedPulse</span>
        </div>
        <Link
          href="/dashboard"
          className="text-sm text-indigo-300 hover:text-white transition-colors border border-indigo-500/40 hover:border-indigo-400 rounded-lg px-4 py-2"
        >
          Admin Dashboard →
        </Link>
      </nav>

      {/* ── Hero ── */}
      <section className="text-center pt-16 pb-10 px-4">
        <div className="inline-flex items-center gap-2 bg-indigo-500/20 border border-indigo-400/30 rounded-full px-4 py-1.5 mb-6">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
          <span className="text-indigo-300 text-sm font-medium">AI-Powered Analysis on Every Submission</span>
        </div>
        <h1 className="text-5xl font-extrabold text-white tracking-tight mb-4">
          Share Your <span className="text-indigo-400">Feedback</span>
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Help us build better products. Your feedback is instantly analysed by Gemini AI and prioritised for our team.
        </p>
      </section>

      {/* ── Form Card ── */}
      <section className="flex-1 flex items-start justify-center px-4 pb-16">
        <div className="w-full max-w-2xl">
          {/* Success State */}
          {submitState === "success" && (
            <div className="mb-6 p-5 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-start gap-3">
              <span className="text-2xl">✅</span>
              <div>
                <p className="font-semibold text-emerald-200 text-lg">Feedback submitted!</p>
                <p className="text-sm mt-1">Our AI is analysing your submission now. Thank you for helping us improve!</p>
              </div>
            </div>
          )}

          {/* Error State */}
          {submitState === "error" && (
            <div className="mb-6 p-5 rounded-2xl bg-red-500/20 border border-red-400/40 text-red-300 flex items-start gap-3">
              <span className="text-2xl">❌</span>
              <div>
                <p className="font-semibold text-red-200">Submission failed</p>
                <p className="text-sm mt-1">{errorMessage}</p>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-sm space-y-6 shadow-2xl"
          >
            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Title <span className="text-indigo-400">*</span>
              </label>
              <input
                id="feedback-title"
                type="text"
                value={formData.title}
                onChange={(e) => handleChange("title", e.target.value)}
                placeholder="Brief summary of your feedback…"
                maxLength={120}
                className={`w-full bg-white/5 border ${
                  errors.title ? "border-red-500" : "border-white/15"
                } rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition`}
              />
              <div className="flex justify-between mt-1">
                {errors.title ? (
                  <p className="text-red-400 text-xs">{errors.title}</p>
                ) : (
                  <span />
                )}
                <span className="text-slate-500 text-xs ml-auto">{formData.title.length}/120</span>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Description <span className="text-indigo-400">*</span>
                <span className="text-slate-500 font-normal ml-1">(min 20 characters)</span>
              </label>
              <textarea
                id="feedback-description"
                ref={descRef}
                rows={5}
                value={formData.description}
                onChange={(e) => handleChange("description", e.target.value)}
                placeholder="Describe your feedback in detail. What happened? What did you expect?"
                maxLength={MAX_DESCRIPTION}
                className={`w-full bg-white/5 border ${
                  errors.description ? "border-red-500" : "border-white/15"
                } rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition resize-none`}
              />
              <div className="flex justify-between mt-1">
                {errors.description ? (
                  <p className="text-red-400 text-xs">{errors.description}</p>
                ) : (
                  <span />
                )}
                {/* Character counter (Requirement 1.6) */}
                <span
                  className={`text-xs ml-auto ${
                    charCount < MIN_DESCRIPTION
                      ? "text-amber-400"
                      : charCount > MAX_DESCRIPTION * 0.9
                      ? "text-red-400"
                      : "text-slate-500"
                  }`}
                >
                  {charCount}/{MAX_DESCRIPTION}
                  {charCount < MIN_DESCRIPTION && ` (need ${MIN_DESCRIPTION - charCount} more)`}
                </span>
              </div>
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Category <span className="text-indigo-400">*</span>
              </label>
              <select
                id="feedback-category"
                value={formData.category}
                onChange={(e) => handleChange("category", e.target.value)}
                className={`w-full bg-slate-900 border ${
                  errors.category ? "border-red-500" : "border-white/15"
                } rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition`}
              >
                <option value="">Select a category…</option>
                <option value="Bug">🐛 Bug</option>
                <option value="Feature Request">✨ Feature Request</option>
                <option value="Improvement">🔧 Improvement</option>
                <option value="Other">💬 Other</option>
              </select>
              {errors.category && <p className="text-red-400 text-xs mt-1">{errors.category}</p>}
            </div>

            {/* Name + Email (optional) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Your Name <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  id="feedback-name"
                  type="text"
                  value={formData.submitterName}
                  onChange={(e) => handleChange("submitterName", e.target.value)}
                  placeholder="Sandun…"
                  className="w-full bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Your Email <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  id="feedback-email"
                  type="email"
                  value={formData.submitterEmail}
                  onChange={(e) => handleChange("submitterEmail", e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full bg-white/5 border ${
                    errors.submitterEmail ? "border-red-500" : "border-white/15"
                  } rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition`}
                />
                {errors.submitterEmail && (
                  <p className="text-red-400 text-xs mt-1">{errors.submitterEmail}</p>
                )}
              </div>
            </div>

            {/* Submit */}
            <button
              id="feedback-submit"
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white font-semibold py-3.5 rounded-xl transition-all duration-200 hover:shadow-lg hover:shadow-indigo-500/30 active:scale-[0.99] flex items-center justify-center gap-2 text-base"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Analysing with Gemini AI…
                </>
              ) : (
                <>
                  <span>🚀</span> Submit Feedback
                </>
              )}
            </button>

            <p className="text-center text-slate-600 text-xs">
              Submissions are rate-limited to 5 per hour to prevent spam.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}