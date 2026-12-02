"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useSpring,
  useTransform,
} from "framer-motion";
import GlassCard from "../../components/ui/GlassCard";
import {
  ArrowUpRight,
  ArrowDownRight,
  Award,
  Landmark,
  Plus,
  X,
  CheckCircle2,
  Receipt,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Sparkles,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type LedgerEntry = {
  id: number;
  receipt_no: string;
  entry_type: "revenue" | "expense";
  category: string;
  title: string;
  amount_bdt: number;
  source: string;
  points: number;
  created_at: string;
};

type LoanApplication = {
  id: number;
  reference_code: string;
  requested_amount_bdt: number;
  repayment_amount_bdt: number;
  status: string;
  created_at: string;
};

type LedgerSummary = {
  total_revenue_bdt: number;
  total_expenses_bdt: number;
  net_profit_bdt: number;
  profit_margin_pct: number;
  reward_points: number;
  max_loan_eligible_bdt: number;
  entries: LedgerEntry[];
  loans: LoanApplication[];
};

function RollingNumber({
  value,
  prefix = "৳",
  suffix = "",
  decimals = 0,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const spring = useSpring(value, { mass: 0.8, stiffness: 95, damping: 18 });
  const display = useTransform(spring, (curr) =>
    `${prefix}${curr.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}${suffix}`
  );

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  return <motion.span className="tabular-nums">{display}</motion.span>;
}

function formatTxDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

export default function FinanceLedgerPage() {
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [language, setLanguage] = useState<"en" | "bn">("en");

  const [filterMode, setFilterMode] = useState<
    "all" | "revenue" | "expense" | "Marketplace Sync"
  >("all");
  const [selectedReceipt, setSelectedReceipt] = useState<LedgerEntry | null>(null);
  const [isAddEntryOpen, setIsAddEntryOpen] = useState(false);
  const [isLoanDrawerOpen, setIsLoanDrawerOpen] = useState(false);
  const [loanAmount, setLoanAmount] = useState<number>(15000);

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const copy =
    language === "en"
      ? {
          title: "Farm Finance Ledger",
          subtitle: "Deterministic P&L tracking, auto-synced marketplace receipts, and micro-loan readiness.",
          recordCash: "Record Cash Entry",
          revenue: "Harvest Revenue",
          expenses: "Total Expenses",
          netProfit: "Net Profit & Margin",
          pointsTitle: "Reward Points & Micro-Loan Readiness",
          pointsSub: "Verified points earned from marketplace deals and logged receipts.",
          eligibleLimit: "Deterministic Credit Limit",
          applyLoan: "Apply for Micro-Loan",
          transactions: "Auditable Ledger Entries",
          filterAll: "All",
          filterRevenue: "Revenue",
          filterExpense: "Expenses",
          filterSync: "Marketplace Sync",
          colDate: "Date",
          colCategory: "Category",
          colDesc: "Description",
          colSource: "Source",
          colAmount: "Amount",
          emptyLedger: "No ledger entries yet. Accept a buyer bid in Marketplace or record a cash entry above.",
          addModalTitle: "Record Offline Cash Entry",
          entryType: "Transaction Type",
          typeExpense: "Expense (-৳)",
          typeRevenue: "Revenue (+৳)",
          category: "Category",
          description: "Description",
          amount: "Amount (৳ BDT)",
          saveEntry: "Save to PostgreSQL Ledger",
          loanDrawerTitle: "Seasonal Micro-Loan Application",
          loanSliderLabel: "Select Loan Amount (4% flat seasonal fee)",
          repaymentLabel: "Estimated Post-Harvest Repayment",
          submitLoan: "Submit Verified Application",
          receiptTitle: "Digital Ledger Receipt",
        }
      : {
          title: "খামার আর্থিক খাতা",
          subtitle: "স্বয়ংক্রিয় বাজার বিক্রয়ের হিসাব, খরচ ও ক্ষুদ্রঋণ যোগ্যতা।",
          recordCash: "নগদ হিসাব যোগ করুন",
          revenue: "মোট আয়",
          expenses: "মোট খরচ",
          netProfit: "নিট লাভ ও হার",
          pointsTitle: "রিওয়ার্ড পয়েন্ট ও ক্ষুদ্রঋণ যোগ্যতা",
          pointsSub: "যাচাইকৃত লেনদেন থেকে অর্জিত পয়েন্ট।",
          eligibleLimit: "সর্বোচ্চ ঋণ সীমা",
          applyLoan: "ক্ষুদ্রঋণের আবেদন করুন",
          transactions: "লেনদেনের বিবরণী",
          filterAll: "সব",
          filterRevenue: "আয়",
          filterExpense: "খরচ",
          filterSync: "বাজার সিঙ্ক",
          colDate: "তারিখ",
          colCategory: "ধরন",
          colDesc: "বিবরণ",
          colSource: "উৎস",
          colAmount: "পরিমাণ",
          emptyLedger: "এখনও কোনো হিসাব নেই। বাজারে দর গ্রহণ করুন অথবা উপরে নতুন হিসাব যোগ করুন।",
          addModalTitle: "নগদ আয় বা খরচ যোগ করুন",
          entryType: "লেনদেনের ধরন",
          typeExpense: "খরচ (-৳)",
          typeRevenue: "আয় (+৳)",
          category: "বিভাগ",
          description: "বিবরণ",
          amount: "টাকার পরিমাণ (৳)",
          saveEntry: "খাতায় সংরক্ষণ করুন",
          loanDrawerTitle: "মৌসুমি ক্ষুদ্রঋণ আবেদন",
          loanSliderLabel: "ঋণের পরিমাণ নির্বাচন করুন (৪% মৌসুমি ফি)",
          repaymentLabel: "ফসল তোলার পর পরিশোধযোগ্য",
          submitLoan: "আবেদন জমা দিন",
          receiptTitle: "ডিজিটাল রসিদ",
        };

  const fetchSummary = useCallback(async () => {
    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setLoading(false);
      setBannerError("Please sign in as a Farmer to view your Finance Ledger.");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/ledger/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not load ledger summary.");
      setSummary(data);
      setLoanAmount((prev) =>
        Math.min(data.max_loan_eligible_bdt, Math.max(5000, prev))
      );
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to load ledger.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const filteredEntries = useMemo(() => {
    if (!summary) return [];
    if (filterMode === "all") return summary.entries;
    if (filterMode === "Marketplace Sync") {
      return summary.entries.filter((e) => e.source === "Marketplace Sync");
    }
    return summary.entries.filter((e) => e.entry_type === filterMode);
  }, [summary, filterMode]);

  async function handleAddEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(`${API_BASE}/api/ledger/entries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entry_type: String(formData.get("entry_type")),
          category: String(formData.get("category")),
          title: String(formData.get("title")).trim(),
          amount_bdt: Number(formData.get("amount_bdt")),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to save entry.");

      setIsAddEntryOpen(false);
      setBannerSuccess(`Saved "${data.title}" (${data.receipt_no}) to PostgreSQL.`);
      await fetchSummary();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Error saving entry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoanSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(`${API_BASE}/api/ledger/loans`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ requested_amount_bdt: loanAmount }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Loan submission failed.");

      setIsLoanDrawerOpen(false);
      setBannerSuccess(
        `Micro-loan application ${data.reference_code} (৳${data.requested_amount_bdt.toLocaleString()}) submitted!`
      );
      await fetchSummary();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Error submitting loan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-7 text-[#0f291e] pb-12">
        {/* Header Bar */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="text-3xl font-black tracking-tight text-[#0f291e] md:text-[2.4rem]">
                {copy.title}
              </h2>
              <div className="relative flex items-center rounded-full border border-white/90 bg-white/55 p-1 shadow-[inset_0_1px_2px_rgba(15,41,30,0.08)] backdrop-blur-xl">
                {(["bn", "en"] as const).map((option) => (
                  <button
                    type="button"
                    key={option}
                    onClick={() => setLanguage(option)}
                    aria-pressed={language === option}
                    className="relative z-10 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0f291e]"
                  >
                    {language === option && (
                      <motion.span
                        layoutId="ledger-language-pill"
                        className="absolute inset-0 -z-10 rounded-full border border-white/90 bg-white/90 shadow-sm"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    {option === "bn" ? "বাংলা" : "EN"}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-sm text-[#40564a] md:text-base">{copy.subtitle}</p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              setBannerError(null);
              setIsAddEntryOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-[1.15rem] bg-[#0f4935] px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_30px_rgba(15,73,53,0.2)] transition-colors hover:bg-[#0b3d2c] cursor-pointer self-start md:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>{copy.recordCash}</span>
          </motion.button>
        </div>

        {/* Status Banners */}
        {bannerError && (
          <div className="flex items-center justify-between gap-3 rounded-warm border border-daichi-clay/30 bg-daichi-clay/15 px-4 py-3 text-xs font-semibold text-daichi-clay">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {bannerError}
            </span>
            <button type="button" onClick={() => setBannerError(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {bannerSuccess && (
          <div className="flex items-center justify-between gap-3 rounded-warm border border-emerald-600/30 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-[#0f4935]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {bannerSuccess}
            </span>
            <button type="button" onClick={() => setBannerSuccess(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm font-medium text-[#40564a] gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-[#0f4935]" />
            <span>Loading PostgreSQL Finance Ledger...</span>
          </div>
        ) : summary ? (
          <>
            {/* 3-Column Deterministic P&L Bento Cards */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl">
                <div className="flex items-center justify-between text-xs font-semibold text-[#40564a] mb-2">
                  <span>{copy.revenue}</span>
                  <span className="rounded-full bg-emerald-500/15 p-1.5 text-[#0f4935]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-black tracking-tight text-[#0f4935]">
                  <RollingNumber value={summary.total_revenue_bdt} />
                </p>
              </GlassCard>

              <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl">
                <div className="flex items-center justify-between text-xs font-semibold text-[#40564a] mb-2">
                  <span>{copy.expenses}</span>
                  <span className="rounded-full bg-daichi-clay/15 p-1.5 text-daichi-clay">
                    <ArrowDownRight className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-black tracking-tight text-daichi-clay">
                  <RollingNumber value={summary.total_expenses_bdt} />
                </p>
              </GlassCard>

              <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl">
                <div className="flex items-center justify-between text-xs font-semibold text-[#40564a] mb-2">
                  <span>{copy.netProfit}</span>
                  <span className="rounded-full bg-[#e8f2e9] px-2.5 py-0.5 text-[11px] font-bold text-[#17452e]">
                    {summary.profit_margin_pct}% margin
                  </span>
                </div>
                <p className="text-3xl font-black tracking-tight text-[#0f291e]">
                  <RollingNumber value={summary.net_profit_bdt} />
                </p>
              </GlassCard>
            </div>

{/* Deep Forest Credit & Reward Points Pass */}
            <div className="rounded-[1.6rem] bg-gradient-to-br from-[#0f4935] to-[#163d2e] p-6 md:p-7 text-white shadow-[0_20px_45px_rgba(15,41,30,0.22)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <Award className="h-6 w-6 text-emerald-300" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-bold tracking-tight">{copy.pointsTitle}</h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/30 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                      <Sparkles className="h-3 w-3" /> {summary.reward_points} pts
                    </span>
                  </div>
                  <p className="text-xs text-emerald-100/80">{copy.pointsSub}</p>
                  {summary.loans.length > 0 && (
                    <p className="text-xs text-emerald-300 font-semibold pt-1">
                      Latest Application: {summary.loans[0].reference_code} • ৳
                      {summary.loans[0].requested_amount_bdt.toLocaleString()} (
                      {summary.loans[0].status})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t lg:border-t-0 border-white/15 pt-4 lg:pt-0">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">
                    {copy.eligibleLimit}
                  </p>
                  <p className="text-2xl font-black tabular-nums">
                    ৳{summary.max_loan_eligible_bdt.toLocaleString()}
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setIsLoanDrawerOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-extrabold text-[#0f4935] shadow-md hover:bg-emerald-50 transition cursor-pointer"
                >
                  <Landmark className="h-4 w-4" />
                  <span>{copy.applyLoan}</span>
                </motion.button>
              </div>
            </div>

{/* Filterable Auditable Ledger Table */}
            <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl overflow-hidden p-0">
              <div className="p-5 border-b border-[#dce8df] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h3 className="font-bold text-base text-[#0f291e]">{copy.transactions}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "all", label: copy.filterAll },
                      { key: "Marketplace Sync", label: copy.filterSync },
                      { key: "revenue", label: copy.filterRevenue },
                      { key: "expense", label: copy.filterExpense },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterMode(tab.key)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                        filterMode === tab.key
                          ? "bg-[#0f4935] text-white"
                          : "bg-white/75 text-[#40564a] hover:bg-white"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredEntries.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#40564a]">
                  {copy.emptyLedger}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-[#52675b] bg-[#f4f8f5] border-b border-[#dce8df]">
                      <tr>
                        <th className="py-3.5 px-5">{copy.colDate}</th>
                        <th className="py-3.5 px-4">{copy.colCategory}</th>
                        <th className="py-3.5 px-4">{copy.colDesc}</th>
                        <th className="py-3.5 px-4">{copy.colSource}</th>
                        <th className="py-3.5 px-5 text-right">{copy.colAmount}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6efe8]">
                      <AnimatePresence initial={false}>
                        {filteredEntries.map((entry) => {
                          const isRevenue = entry.entry_type === "revenue";
                          return (
                            <motion.tr
                              key={entry.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0 }}
                              onClick={() => setSelectedReceipt(entry)}
                              className="hover:bg-white/90 transition cursor-pointer"
                            >
                              <td className="py-3.5 px-5 text-xs font-medium text-[#52675b] whitespace-nowrap">
                                {formatTxDate(entry.created_at)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className="rounded-full bg-[#e8f2e9] px-2.5 py-0.5 text-xs font-semibold text-[#17452e]">
                                  {entry.category}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#0f291e]">
                                {entry.title}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    entry.source === "Marketplace Sync"
                                      ? "bg-emerald-500/15 text-[#0f4935]"
                                      : "bg-daichi-sand/70 text-daichi-charcoal"
                                  }`}
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  {entry.source}
                                </span>
                              </td>
                              <td
                                className={`py-3.5 px-5 text-right font-extrabold tabular-nums whitespace-nowrap ${
                                  isRevenue ? "text-[#0f4935]" : "text-daichi-clay"
                                }`}
                              >
                                {isRevenue ? "+" : "-"}৳{entry.amount_bdt.toLocaleString()}
                              </td>
                            </motion.tr>
                          );
                        })}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>
          </>
        ) : null}  

{/* Record Cash Entry Drawer */}
        {isAddEntryOpen && (
          <div
            className="fixed inset-0 bg-black/25 backdrop-blur-sm flex justify-end z-50"
            onClick={() => setIsAddEntryOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md bg-white/95 h-full p-6 space-y-5 overflow-y-auto border-l border-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-[#dce8df] pb-4">
                <h3 className="font-bold text-lg text-[#0f291e]">{copy.addModalTitle}</h3>
                <button
                  type="button"
                  onClick={() => setIsAddEntryOpen(false)}
                  className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleAddEntry} className="space-y-4">
                <label className="block space-y-1 text-xs font-bold text-[#0f291e]">
                  {copy.entryType}
                  <select
                    name="entry_type"
                    defaultValue="expense"
                    className="w-full rounded-xl border border-[#cbded0] bg-white px-3 py-2.5 text-sm font-medium"
                  >
                    <option value="expense">{copy.typeExpense}</option>
                    <option value="revenue">{copy.typeRevenue}</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs font-bold text-[#0f291e]">
                  {copy.category}
                  <select
                    name="category"
                    defaultValue="Fertilizer"
                    className="w-full rounded-xl border border-[#cbded0] bg-white px-3 py-2.5 text-sm font-medium"
                  >
                    <option value="Seed">Seed</option>
                    <option value="Fertilizer">Fertilizer</option>
                    <option value="Labor">Labor</option>
                    <option value="Transport">Transport</option>
                    <option value="Local Sale">Local Sale</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs font-bold text-[#0f291e]">
                  {copy.description}
                  <input
                    name="title"
                    required
                    maxLength={120}
                    placeholder="e.g., Urea 50kg bag purchase"
                    className="w-full rounded-xl border border-[#cbded0] bg-white px-3 py-2.5 text-sm"
                  />
                </label>

                <label className="block space-y-1 text-xs font-bold text-[#0f291e]">
                  {copy.amount}
                  <input
                    name="amount_bdt"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    placeholder="1350"
                    className="w-full rounded-xl border border-[#cbded0] bg-white px-3 py-2.5 text-sm font-bold"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#0f4935] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#0b3d2c] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Saving..." : copy.saveEntry}
                </button>
              </form>
            </section>
          </div>
        )}

        {/* Micro-Loan Application Drawer */}
        {isLoanDrawerOpen && summary && (
          <div
            className="fixed inset-0 bg-black/25 backdrop-blur-sm flex justify-end z-50"
            onClick={() => setIsLoanDrawerOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md bg-white/95 h-full p-6 space-y-6 overflow-y-auto border-l border-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-[#dce8df] pb-4">
                <h3 className="font-bold text-lg text-[#0f291e]">{copy.loanDrawerTitle}</h3>
                <button
                  type="button"
                  onClick={() => setIsLoanDrawerOpen(false)}
                  className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleLoanSubmit} className="space-y-5">
                <div className="rounded-2xl bg-[#f4f8f5] border border-[#dce8df] p-4 space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-[#40564a]">
                    <span>{copy.loanSliderLabel}</span>
                    <span>Max: ৳{summary.max_loan_eligible_bdt.toLocaleString()}</span>
                  </div>
                  <p className="text-3xl font-black text-[#0f4935] tabular-nums">
                    ৳{loanAmount.toLocaleString()}
                  </p>
                  <input
                    type="range"
                    min={5000}
                    max={summary.max_loan_eligible_bdt}
                    step={500}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    className="w-full accent-[#0f4935] cursor-pointer"
                  />
                </div>

                <div className="rounded-2xl border border-[#dce8df] p-4 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#40564a]">{copy.repaymentLabel}</span>
                  <span className="text-base font-extrabold text-[#0f291e] tabular-nums">
                    ৳{Math.round(loanAmount * 1.04).toLocaleString()}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#0f4935] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#0b3d2c] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Submitting..." : copy.submitLoan}
                </button>
              </form>
            </section>
          </div>
        )}        

{/* Digital Receipt Modal */}
        {selectedReceipt && (
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50"
            onClick={() => setSelectedReceipt(null)}
          >
            <div
              className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-[#dce8df] space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-dashed border-[#cbded0] pb-3">
                <div className="flex items-center gap-2 text-[#0f4935] font-bold text-sm">
                  <Receipt className="h-4 w-4" />
                  <span>{copy.receiptTitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedReceipt(null)}
                  className="text-[#52675b] hover:text-black cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#52675b]">Receipt No:</span>
                  <span className="font-mono font-bold text-[#0f291e]">
                    {selectedReceipt.receipt_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52675b]">Date:</span>
                  <span className="font-semibold">{formatTxDate(selectedReceipt.created_at)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52675b]">Source:</span>
                  <span className="font-semibold text-[#0f4935]">{selectedReceipt.source}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52675b]">Points Earned:</span>
                  <span className="font-bold text-emerald-700">+{selectedReceipt.points} pts</span>
                </div>
              </div>

              <div className="border-t border-dashed border-[#cbded0] pt-3">
                <p className="text-xs text-[#52675b]">{selectedReceipt.title}</p>
                <p
                  className={`text-2xl font-black mt-1 tabular-nums ${
                    selectedReceipt.entry_type === "revenue"
                      ? "text-[#0f4935]"
                      : "text-daichi-clay"
                  }`}
                >
                  {selectedReceipt.entry_type === "revenue" ? "+" : "-"}৳
                  {selectedReceipt.amount_bdt.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}