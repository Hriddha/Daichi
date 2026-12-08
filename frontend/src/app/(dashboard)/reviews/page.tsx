"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  MapPin,
  FileText,
  Sparkles,
  Send,
  RefreshCw,
  ImageOff,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ReviewTicket {
  id: number;
  ticket_code: string;
  farmer_name: string;
  farmer_region: string;
  crop_name: string;
  image_filename: string;
  image_data_url: string | null;
  predicted_label: string;
  confidence_pct: number;
  review_status: "pending" | "verified";
  treatment_summary: string | null;
  verified_diagnosis: string | null;
  approved_dosage: string | null;
  agronomist_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

type StatusFilter = "all" | "pending" | "verified";

function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default function FieldReviewQueuePage() {
  const [roleChecked, setRoleChecked] = useState<boolean>(false);
  const [roleBlocked, setRoleBlocked] = useState<boolean>(false);

  const [tickets, setTickets] = useState<ReviewTicket[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [verifiedDiagnosis, setVerifiedDiagnosis] = useState<string>("");
  const [approvedDosage, setApprovedDosage] = useState<string>("");
  const [agronomistNotes, setAgronomistNotes] = useState<string>("");

  const fetchQueue = useCallback(async () => {
    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/scanner/review-queue?status=all`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403) {
        setRoleBlocked(true);
        return;
      }
      if (!res.ok) return;

      const data: ReviewTicket[] = await res.json();
      setTickets(data);

      if (data.length > 0) {
        setSelectedId((prev) => {
          if (prev && data.some((t) => t.id === prev)) return prev;
          const firstPending = data.find((t) => t.review_status === "pending");
          return (firstPending || data[0]).id;
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem("daichi_user");
    let blocked = false;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.role && parsed.role !== "agronomist") {
          blocked = true;
        }
      } catch {
        // ignore malformed storage entry
      }
    }

    setRoleBlocked(blocked);
    setRoleChecked(true);

    if (!blocked) {
      fetchQueue();
    } else {
      setIsLoading(false);
    }
  }, [fetchQueue]);

  const selectedTicket = tickets.find((t) => t.id === selectedId) || null;

  useEffect(() => {
    if (!selectedTicket) return;
    setVerifiedDiagnosis(
      selectedTicket.verified_diagnosis ||
        selectedTicket.predicted_label.replace(/^With\s+/i, "").trim()
    );
    setApprovedDosage(
      selectedTicket.approved_dosage ||
        "Spray Copper Hydroxide 77 WP @ 2 g/L of water at 7-day intervals during cool morning hours. Avoid spraying before rain."
    );
    setAgronomistNotes(
      selectedTicket.agronomist_notes ||
        "Visual symptoms verified against BARI/BRRI field protocol. Remove heavily infected lower leaves before foliar spray."
    );
  }, [selectedTicket]);

  const filteredTickets = tickets.filter((t) =>
    filter === "all" ? true : t.review_status === filter
  );

  const pendingCount = tickets.filter((t) => t.review_status === "pending").length;
  const verifiedCount = tickets.filter((t) => t.review_status === "verified").length;

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;

    const token = localStorage.getItem("daichi_token");
    if (!token) return;

    setIsSubmitting(true);
    setBannerMessage(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/scanner/${selectedTicket.id}/resolve`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            verified_diagnosis: verifiedDiagnosis,
            approved_dosage: approvedDosage,
            agronomist_notes: agronomistNotes,
          }),
        }
      );

      if (!res.ok) {
        throw new Error("Failed to submit Agronomist verification.");
      }

      setBannerMessage(
        `Ticket #${selectedTicket.ticket_code} verified and pushed back to ${selectedTicket.farmer_name}'s scanner log.`
      );
      await fetchQueue();
    } catch (err: unknown) {
      setBannerMessage(
        err instanceof Error ? err.message : "Could not save review."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!roleChecked) {
    return (
      <div className="glass-panel rounded-warm-lg p-10 border border-white/80 max-w-xl mx-auto mt-10 text-center text-xs text-daichi-muted">
        Verifying officer credentials...
      </div>
    );
  }

  if (roleBlocked) {
    return (
      <div className="glass-panel rounded-warm-lg p-10 border border-white/80 max-w-xl mx-auto mt-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-500/15 text-amber-800 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-daichi-charcoal">
          Agronomist Portal Access Only
        </h2>
        <p className="text-xs text-daichi-muted leading-relaxed">
          Only verified Agriculture Extension Officers (<strong>Agronomist</strong> role) can inspect and approve escalated field scans. Farmers automatically receive approved dosages in their Crop Scanner history.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href="/scanner"
            className="px-4 py-2 rounded-warm bg-white border border-daichi-charcoal/15 text-xs font-bold text-daichi-charcoal hover:bg-daichi-sand/30 transition"
          >
            Back to Crop Scanner
          </Link>
          <Link
            href="/login"
            className="px-4 py-2 rounded-warm bg-daichi-forest text-white text-xs font-bold hover:bg-daichi-forest/90 transition"
          >
            Switch to Agronomist Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-900 text-[11px] font-semibold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
            <span>DAE / BARI Human-in-the-Loop Agronomist Portal</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-daichi-charcoal tracking-tight">
            Field Review Queue{" "}
            <span className="text-base font-medium text-daichi-muted">
              / কৃষি কর্মকর্তা যাচাই কেন্দ্র
            </span>
          </h1>
          <p className="text-xs text-daichi-muted mt-1">
            Inspect low-confidence (&lt; 75%) or farmer-escalated leaf scans, confirm disease classification, and release verified dosage instructions.
          </p>
        </div>

        <button
          onClick={fetchQueue}
          className="bg-white/80 hover:bg-white border border-daichi-charcoal/15 text-daichi-charcoal px-4 py-2.5 rounded-warm text-xs font-bold flex items-center gap-2 shadow-xs transition self-start cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
          />
          <span>Refresh PostgreSQL Queue</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-daichi-muted">
              Pending Officer Review
            </p>
            <p className="text-2xl font-extrabold text-amber-800 mt-0.5 tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-warm bg-amber-500/15 flex items-center justify-center text-amber-800">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-daichi-muted">
              Verified &amp; Released
            </p>
            <p className="text-2xl font-extrabold text-daichi-forest mt-0.5 tabular-nums">
              {verifiedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-warm bg-emerald-500/15 flex items-center justify-center text-daichi-forest">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-daichi-muted">
              Total Escalated Scans
            </p>
            <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
              {tickets.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-warm bg-daichi-forest/10 flex items-center justify-center text-daichi-forest">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div className="p-3.5 rounded-warm-lg bg-emerald-500/15 border border-emerald-600/30 text-daichi-forest text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 Cols): Escalated Ticket Inbox */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-warm-lg p-4 border border-white/80 space-y-3">
            <div className="grid grid-cols-3 gap-1.5 bg-daichi-bg/80 p-1 rounded-warm border border-daichi-charcoal/10">
              {(
                [
                  { id: "all", label: `All (${tickets.length})` },
                  { id: "pending", label: `Pending (${pendingCount})` },
                  { id: "verified", label: `Verified (${verifiedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    filter === tab.id
                      ? "bg-daichi-forest text-white shadow-xs"
                      : "text-daichi-muted hover:text-daichi-charcoal"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredTickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-daichi-muted space-y-1.5">
                <p className="font-semibold text-daichi-charcoal">
                  No tickets in this view
                </p>
                <p>
                  Scans scoring below 75% or escalated from the Crop Scanner appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
                {filteredTickets.map((ticket) => {
                  const isSelected = ticket.id === selectedTicket?.id;
                  const isPending = ticket.review_status === "pending";
                  return (
                    <button
                      key={ticket.id}
                      onClick={() => setSelectedId(ticket.id)}
                      className={`w-full p-3 rounded-warm border text-left transition-all flex items-center gap-3 cursor-pointer ${
                        isSelected
                          ? "bg-white border-daichi-forest/50 shadow-sm"
                          : "bg-white/50 border-white/80 hover:bg-white/80"
                      }`}
                    >
                      {ticket.image_data_url ? (
                        <img
                          src={ticket.image_data_url}
                          alt={ticket.image_filename}
                          className="w-14 h-14 rounded-lg object-cover shrink-0 border border-daichi-charcoal/10"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-daichi-sand/60 flex items-center justify-center shrink-0 text-daichi-muted">
                          <ImageOff className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-daichi-forest">
                            #{ticket.ticket_code}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isPending
                                ? "bg-amber-500/15 text-amber-800"
                                : "bg-emerald-500/15 text-daichi-forest"
                            }`}
                          >
                            {isPending ? "Pending Review" : "Verified"}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-daichi-charcoal truncate">
                          {ticket.verified_diagnosis ||
                            ticket.predicted_label.replace(/^With\s+/i, "")}
                        </p>

                        <div className="flex items-center justify-between text-[10px] text-daichi-muted">
                          <span className="truncate">
                            {ticket.farmer_name} • {ticket.farmer_region}
                          </span>
                          <span className="font-bold tabular-nums shrink-0 ml-2">
                            {ticket.confidence_pct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 Cols): Agronomist Inspection & Resolution Workbench */}
        <div className="lg:col-span-7">
          <AnimatePresence mode="wait">
            {selectedTicket ? (
              <motion.div
                key={selectedTicket.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="glass-panel rounded-warm-lg p-6 border border-white/80 shadow-glass space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-daichi-charcoal/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-daichi-forest text-white text-[11px] font-bold">
                        Ticket #{selectedTicket.ticket_code}
                      </span>
                      <span className="text-xs text-daichi-muted">
                        Submitted {formatTimestamp(selectedTicket.created_at)}
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-daichi-charcoal mt-1.5">
                      AI Preliminary:{" "}
                      {selectedTicket.predicted_label.replace(/^With\s+/i, "")}
                    </h2>
                    <p className="text-xs text-daichi-muted flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-daichi-forest" />
                      <span>
                        {selectedTicket.farmer_name} ({selectedTicket.farmer_region}) • File:{" "}
                        {selectedTicket.image_filename}
                      </span>
                    </p>
                  </div>

                  <div className="px-3 py-2 rounded-warm bg-amber-500/10 border border-amber-500/30 text-right">
                    <p className="text-[10px] font-bold uppercase text-amber-900">
                      ONNX Score
                    </p>
                    <p className="text-lg font-extrabold text-amber-950 tabular-nums">
                      {selectedTicket.confidence_pct.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Leaf Photo Preview + Guardrail Reason */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-5">
                    {selectedTicket.image_data_url ? (
                      <img
                        src={selectedTicket.image_data_url}
                        alt={selectedTicket.image_filename}
                        className="w-full h-44 object-cover rounded-warm border border-daichi-charcoal/10"
                      />
                    ) : (
                      <div className="w-full h-44 rounded-warm bg-daichi-sand/50 flex flex-col items-center justify-center text-xs text-daichi-muted p-4 text-center">
                        <ImageOff className="w-6 h-6 mb-1" />
                        <span>No preview thumbnail stored for older scan</span>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-7 space-y-2.5 text-xs">
                    <div className="p-3.5 rounded-warm bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold text-amber-950">
                          Why This Scan Was Queued
                        </p>
                        <p className="text-amber-900/90 leading-relaxed">
                          {selectedTicket.confidence_pct < 75
                            ? `ONNX confidence (${selectedTicket.confidence_pct.toFixed(1)}%) fell below the 75% automated chemical safety threshold.`
                            : "Farmer manually requested a human Extension Officer second opinion."}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-warm bg-white/70 border border-white flex items-center gap-2 text-daichi-forest font-medium">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        Approving below unlocks verified dosage guidance directly in the farmer&apos;s scan history.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Verification Form */}
                <form onSubmit={handleResolveSubmit} className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-daichi-charcoal mb-1">
                      1. Confirmed / Corrected Diagnosis
                    </label>
                    <input
                      type="text"
                      required
                      value={verifiedDiagnosis}
                      onChange={(e) => setVerifiedDiagnosis(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-warm bg-white/85 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal focus:outline-none focus:border-daichi-forest"
                      placeholder="e.g., Potato Early Blight (Alternaria solani)"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-daichi-charcoal mb-1">
                      2. Approved Dosage &amp; Field Action (Released to Farmer)
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={approvedDosage}
                      onChange={(e) => setApprovedDosage(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-warm bg-white/85 border border-daichi-charcoal/15 text-xs text-daichi-charcoal focus:outline-none focus:border-daichi-forest"
                      placeholder="Enter BARI/BRRI verified fungicide/bactericide dosage and spray interval..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-daichi-charcoal mb-1 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-daichi-forest" />
                      <span>3. Extension Officer Clinical Notes (English / বাংলা)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={agronomistNotes}
                      onChange={(e) => setAgronomistNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-warm bg-white/85 border border-daichi-charcoal/15 text-xs text-daichi-charcoal focus:outline-none focus:border-daichi-forest"
                      placeholder="Additional sanitation or irrigation advice..."
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    {selectedTicket.review_status === "verified" && selectedTicket.reviewed_by ? (
                      <p className="text-[11px] font-semibold text-daichi-forest flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          Verified by {selectedTicket.reviewed_by}
                          {selectedTicket.reviewed_at
                            ? ` on ${formatTimestamp(selectedTicket.reviewed_at)}`
                            : ""}
                        </span>
                      </p>
                    ) : (
                      <span className="text-[11px] text-daichi-muted">
                        Status: Awaiting Officer Sign-Off
                      </span>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="bg-daichi-forest hover:bg-daichi-forest/90 text-white px-5 py-2.5 rounded-warm text-xs font-bold flex items-center gap-2 shadow-md transition cursor-pointer disabled:opacity-60 ml-auto"
                    >
                      <Send className="w-3.5 h-3.5 text-emerald-300" />
                      <span>
                        {isSubmitting
                          ? "Saving Verification..."
                          : selectedTicket.review_status === "verified"
                          ? "Update Verified Guidance"
                          : "Approve & Release to Farmer"}
                      </span>
                    </button>
                  </div>
                </form>
              </motion.div>
            ) : (
              <div className="glass-panel rounded-warm-lg p-12 border border-white/80 text-center text-xs text-daichi-muted">
                Select a ticket from the left queue to inspect the leaf photo and verify treatment.
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}