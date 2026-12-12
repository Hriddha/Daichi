"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Coins,
  FileText,
  Landmark,
  Languages,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";

type Language = "en" | "bn";
type EntryType = "revenue" | "expense";

interface LedgerEntry {
  id: number;
  receipt_no: string;
  entry_type: EntryType | string;
  category: string;
  title: string;
  amount_bdt: number;
  source: string;
  points: number;
  created_at: string;
}

interface LoanApplication {
  id: number;
  reference_code: string;
  requested_amount_bdt: number;
  repayment_amount_bdt: number;
  status: string;
  created_at: string;
}

interface LedgerSummary {
  total_revenue_bdt: number;
  total_expenses_bdt: number;
  net_profit_bdt: number;
  profit_margin_pct: number;
  reward_points: number;
  max_loan_eligible_bdt: number;
  entries: LedgerEntry[];
  loans: LoanApplication[];
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const FILTER_CATEGORIES = [
  "All",
  "Produce Sale",
  "Seed",
  "Fertilizer",
  "Labor",
  "Transport",
  "Farm Input",
] as const;

const MANUAL_EXPENSE_CATEGORIES = [
  "Seed",
  "Fertilizer",
  "Labor",
  "Transport",
  "Farm Input",
] as const;

const MANUAL_REVENUE_CATEGORIES = ["Produce Sale", "Farm Input"] as const;

const COPY = {
  en: {
    langLabel: "Switch language",
    title: "Farm Finance Ledger",
    subtitle:
      "Deterministic harvest accounting, verified receipts, and micro-loan readiness.",
    refresh: "Refresh",
    addEntryBtn: "Log Cash Entry",
    applyLoanBtn: "Micro-Loan",
    loading: "Loading your finance ledger...",
    signInRequired: "Please sign in to view your farm finance ledger.",
    fetchError:
      "Could not load ledger data. Make sure the backend server is running.",
    kpiRevenue: "Harvest Revenue",
    kpiExpenses: "Total Expenses",
    kpiNetProfit: "Net Profit",
    kpiMargin: "margin",
    kpiPoints: "Verified Points",
    kpiPointsSub: "Earned from synced & logged receipts",
    loanBannerTitle: "Micro-Loan Readiness",
    loanBannerDesc:
      "Deterministic credit limit calculated from your verified net profit.",
    eligibleUpTo: "Eligible up to",
    openLoanDrawer: "Apply for Micro-Loan",
    expenseBreakdownTitle: "Expense Breakdown",
    noExpensesYet: "No expenses recorded yet.",
    transactionsTitle: "Ledger Transactions",
    transactionsCount: "entries",
    emptyEntries: "No transactions match this filter yet.",
    emptyEntriesHint:
      "Accept a buyer bid in Marketplace or log a manual cash entry to get started.",
    colDate: "Date",
    colDescription: "Description",
    colCategory: "Category",
    colSource: "Source",
    colAmount: "Amount",
    colReceipt: "Receipt",
    inspectReceipt: "Receipt",
    sourceMarketplace: "Marketplace Sync",
    sourceManual: "Manual Entry",
    loansHistoryTitle: "Recent Loan Applications",
    repaymentLabel: "4% Repayment",
    categories: {
      All: "All",
      "Produce Sale": "Produce Sale",
      Seed: "Seed",
      Fertilizer: "Fertilizer",
      Labor: "Labor",
      Transport: "Transport",
      "Farm Input": "Farm Input",
    } as Record<string, string>,
    receiptModalTag: "Verified Digital Receipt",
    receiptNoLabel: "Receipt No.",
    receiptDateLabel: "Recorded On",
    receiptTypeLabel: "Entry Type",
    receiptCategoryLabel: "Category",
    receiptSourceLabel: "Verification Source",
    receiptPointsLabel: "Points Awarded",
    receiptTotalLabel: "Settled Amount",
    typeRevenue: "Revenue",
    typeExpense: "Expense",
    close: "Close",
    addModalTitle: "Log Offline Cash Entry",
    addModalSub: "Record farm cash revenue or expenses directly to PostgreSQL.",
    entryTypeLabel: "Entry Type",
    categoryLabel: "Category",
    descriptionLabel: "Description",
    descriptionPlaceholder: "e.g., Urea 50kg bag purchase or harvest crew wages",
    amountLabel: "Amount (BDT ৳)",
    amountPlaceholder: "e.g., 1350",
    saveEntry: "Save to Ledger",
    saving: "Saving...",
    entrySaved: "Ledger entry recorded and metrics updated.",
    loanDrawerTag: "Deterministic Agri-Credit",
    loanDrawerTitle: "Apply for Micro-Loan",
    loanDrawerSub:
      "Backed by your verified ledger profit history with transparent 4% seasonal service fee.",
    loanLimitLabel: "Your Verified Credit Limit",
    loanAmountLabel: "Requested Amount",
    loanRepaymentLabel: "Total Repayment (4% flat)",
    loanNetProfitSnapshot: "Verified Net Profit",
    loanMarginSnapshot: "Profit Margin",
    submitLoan: "Submit Loan Application",
    submittingLoan: "Submitting...",
    loanSuccessTitle: "Application Submitted",
    loanSuccessDesc: "Reference code generated and saved to your ledger.",
    minLoanHint: "Minimum request: ৳5,000",
    ptsUnit: "pts",
  },
  bn: {
    langLabel: "ভাষা পরিবর্তন করুন",
    title: "খামারের হিসাব খাতা",
    subtitle:
      "ফসলের আয়-ব্যয়ের নির্ভুল হিসাব, যাচাইকৃত রসিদ এবং কৃষি ক্ষুদ্রঋণের যোগ্যতা।",
    refresh: "রিফ্রেশ",
    addEntryBtn: "নগদ হিসাব যোগ করুন",
    applyLoanBtn: "ক্ষুদ্রঋণ",
    loading: "আপনার হিসাব খাতা লোড হচ্ছে...",
    signInRequired: "হিসাব খাতা দেখতে অনুগ্রহ করে সাইন ইন করুন।",
    fetchError:
      "হিসাব খাতার তথ্য লোড করা যায়নি। ব্যাকএন্ড সার্ভার চালু আছে কিনা দেখুন।",
    kpiRevenue: "ফসল বিক্রির আয়",
    kpiExpenses: "মোট ব্যয়",
    kpiNetProfit: "নিট মুনাফা",
    kpiMargin: "মার্জিন",
    kpiPoints: "যাচাইকৃত পয়েন্ট",
    kpiPointsSub: "রসিদ ও মার্কেটপ্লেস লেনদেন থেকে অর্জিত",
    loanBannerTitle: "ক্ষুদ্রঋণের যোগ্যতা",
    loanBannerDesc: "আপনার যাচাইকৃত নিট মুনাফার ভিত্তিতে নির্ধারিত ঋণসীমা।",
    eligibleUpTo: "সর্বোচ্চ ঋণসীমা",
    openLoanDrawer: "ক্ষুদ্রঋণের আবেদন করুন",
    expenseBreakdownTitle: "ব্যয়ের খাতভিত্তিক হিসাব",
    noExpensesYet: "এখনো কোনো ব্যয় যুক্ত করা হয়নি।",
    transactionsTitle: "লেনদেনের তালিকা",
    transactionsCount: "টি এন্ট্রি",
    emptyEntries: "এই বিভাগে এখনো কোনো লেনদেন নেই।",
    emptyEntriesHint:
      "মার্কেটপ্লেসে ক্রেতার দর গ্রহণ করুন অথবা হাতে নগদ হিসাব যুক্ত করুন।",
    colDate: "তারিখ",
    colDescription: "বিবরণ",
    colCategory: "খাত",
    colSource: "উৎস",
    colAmount: "পরিমাণ",
    colReceipt: "রসিদ",
    inspectReceipt: "রসিদ দেখুন",
    sourceMarketplace: "মার্কেটপ্লেস সিঙ্ক",
    sourceManual: "ম্যানুয়াল এন্ট্রি",
    loansHistoryTitle: "সাম্প্রতিক ঋণ আবেদনসমূহ",
    repaymentLabel: "৪% হারে পরিশোধযোগ্য",
    categories: {
      All: "সব",
      "Produce Sale": "ফসল বিক্রি",
      Seed: "বীজ",
      Fertilizer: "সার",
      Labor: "শ্রমিক মজুরি",
      Transport: "পরিবহন",
      "Farm Input": "কৃষি উপকরণ",
    } as Record<string, string>,
    receiptModalTag: "যাচাইকৃত ডিজিটাল রসিদ",
    receiptNoLabel: "রসিদ নম্বর",
    receiptDateLabel: "তারিখ",
    receiptTypeLabel: "ধরন",
    receiptCategoryLabel: "খাত",
    receiptSourceLabel: "যাচাইকরণ উৎস",
    receiptPointsLabel: "অর্জিত পয়েন্ট",
    receiptTotalLabel: "মোট পরিমাণ",
    typeRevenue: "আয়",
    typeExpense: "ব্যয়",
    close: "বন্ধ করুন",
    addModalTitle: "অফলাইন নগদ হিসাব যোগ করুন",
    addModalSub: "খামারের নগদ আয় বা ব্যয় সরাসরি ডাটাবেসে সংরক্ষণ করুন।",
    entryTypeLabel: "লেনদেনের ধরন",
    categoryLabel: "খাত",
    descriptionLabel: "বিবরণ",
    descriptionPlaceholder: "যেমন: ৫০ কেজি ইউরিয়া সার ক্রয় বা ফসল কাটার মজুরি",
    amountLabel: "টাকার পরিমাণ (৳)",
    amountPlaceholder: "যেমন: 1350",
    saveEntry: "হিসাবে সংরক্ষণ করুন",
    saving: "সংরক্ষণ হচ্ছে...",
    entrySaved: "লেনদেনটি সংরক্ষিত হয়েছে এবং হিসাব হালনাগাদ করা হয়েছে।",
    loanDrawerTag: "নির্ভুল কৃষি-ঋণ",
    loanDrawerTitle: "ক্ষুদ্রঋণের আবেদন করুন",
    loanDrawerSub:
      "আপনার যাচাইকৃত মুনাফার ভিত্তিতে স্বচ্ছ ৪% মৌসুমি সার্ভিস চার্জে ঋণ সুবিধা।",
    loanLimitLabel: "আপনার যাচাইকৃত ঋণসীমা",
    loanAmountLabel: "আবেদনের পরিমাণ",
    loanRepaymentLabel: "মোট পরিশোধযোগ্য (৪% চার্জসহ)",
    loanNetProfitSnapshot: "যাচাইকৃত নিট মুনাফা",
    loanMarginSnapshot: "মুনাফার হার",
    submitLoan: "আবেদন জমা দিন",
    submittingLoan: "জমা হচ্ছে...",
    loanSuccessTitle: "আবেদন সফলভাবে জমা হয়েছে",
    loanSuccessDesc: "রেফারেন্স কোড তৈরি করে আপনার হিসাবে সংরক্ষণ করা হয়েছে।",
    minLoanHint: "সর্বনিম্ন আবেদন: ৳৫,০০০",
    ptsUnit: "পয়েন্ট",
  },
} as const;

function RollingCurrency({
  value,
  prefix = "৳",
  suffix = "",
  decimals = 0,
  locale = "en-US",
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  locale?: string;
}) {
  const spring = useSpring(value, { mass: 0.8, stiffness: 90, damping: 18 });
  const display = useTransform(
    spring,
    (current) =>
      `${prefix}${current.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}${suffix}`
  );

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  return <motion.span className="tabular-nums">{display}</motion.span>;
}

export default function FinanceLedgerPage() {
  const [language, setLanguage] = useState<Language>("en");
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [activeReceipt, setActiveReceipt] = useState<LedgerEntry | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isLoanDrawerOpen, setIsLoanDrawerOpen] = useState(false);

  // Manual entry form state
  const [entryType, setEntryType] = useState<EntryType>("expense");
  const [entryCategory, setEntryCategory] = useState<string>("Fertilizer");
  const [entryTitle, setEntryTitle] = useState("");
  const [entryAmount, setEntryAmount] = useState("");
  const [submittingEntry, setSubmittingEntry] = useState(false);

  // Micro-loan drawer state
  const [loanAmount, setLoanAmount] = useState<number>(15000);
  const [submittingLoan, setSubmittingLoan] = useState(false);
  const [latestLoan, setLatestLoan] = useState<LoanApplication | null>(null);

  const copy = COPY[language];
  const numberLocale = language === "bn" ? "bn-BD" : "en-US";

  // Sync language preference with localStorage ("daichi_lang")
  useEffect(() => {
    const saved = localStorage.getItem("daichi_lang");
    if (saved === "en" || saved === "bn") {
      setLanguage(saved);
    }
  }, []);

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    localStorage.setItem("daichi_lang", nextLang);
  };

  const fetchSummary = useCallback(async (isManualRefresh = false) => {
    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setError("AUTH_REQUIRED");
      setLoading(false);
      return;
    }

    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/ledger/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }

      const data: LedgerSummary = await res.json();
      setSummary(data);
      setLoanAmount((prev) => {
        const max = Math.max(5000, data.max_loan_eligible_bdt);
        return Math.min(Math.max(5000, prev), max);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "FETCH_FAILED");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const formatDate = (isoString: string) => {
    try {
      return new Intl.DateTimeFormat(numberLocale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  };

  const formatCurrency = (amount: number) =>
    `৳${Math.round(amount).toLocaleString(numberLocale)}`;

  const translateCategory = (category: string) =>
    copy.categories[category] || category;

  const translateSource = (source: string) => {
    if (source.toLowerCase().includes("manual")) return copy.sourceManual;
    if (source.toLowerCase().includes("marketplace"))
      return copy.sourceMarketplace;
    return source;
  };

  const filteredEntries = useMemo(() => {
    const entries = summary?.entries ?? [];
    if (selectedCategory === "All") return entries;
    return entries.filter((item) => item.category === selectedCategory);
  }, [summary, selectedCategory]);

  const expenseBreakdown = useMemo(() => {
    const entries = summary?.entries ?? [];
    const totalExpenses = summary?.total_expenses_bdt ?? 0;
    const totalsByCat = new Map<string, number>();

    for (const entry of entries) {
      if (entry.entry_type === "expense") {
        totalsByCat.set(
          entry.category,
          (totalsByCat.get(entry.category) ?? 0) + entry.amount_bdt
        );
      }
    }

    return Array.from(totalsByCat.entries())
      .map(([category, total]) => ({
        category,
        total,
        pct: totalExpenses > 0 ? (total / totalExpenses) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [summary]);

  const handleEntryTypeChange = (nextType: EntryType) => {
    setEntryType(nextType);
    setEntryCategory(nextType === "revenue" ? "Produce Sale" : "Fertilizer");
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("daichi_token");
    const numericAmount = parseFloat(entryAmount);
    if (
      !token ||
      !entryTitle.trim() ||
      isNaN(numericAmount) ||
      numericAmount <= 0
    ) {
      return;
    }

    setSubmittingEntry(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/ledger/entries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entry_type: entryType,
          category: entryCategory,
          title: entryTitle.trim(),
          amount_bdt: numericAmount,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }

      setEntryTitle("");
      setEntryAmount("");
      setIsAddModalOpen(false);
      setBanner(copy.entrySaved);
      await fetchSummary(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.fetchError);
    } finally {
      setSubmittingEntry(false);
    }
  };

  const handleSubmitLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("daichi_token");
    if (!token) return;

    setSubmittingLoan(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/ledger/loans`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requested_amount_bdt: loanAmount,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }

      const created: LoanApplication = await res.json();
      setLatestLoan(created);
      await fetchSummary(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.fetchError);
    } finally {
      setSubmittingLoan(false);
    }
  };

  const maxLoan = Math.max(5000, summary?.max_loan_eligible_bdt ?? 15000);
  const repaymentEstimate = Math.round(loanAmount * 1.04);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6 pb-12 text-[#0f291e]">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-black tracking-tight text-[#0f291e] md:text-[2.25rem]">
                {copy.title}
              </h1>

              {/* Unified Languages-Icon Switcher */}
              <div
                role="group"
                aria-label={copy.langLabel}
                className="inline-flex items-center gap-1 rounded-xl border border-[#d6e4da] bg-white/80 p-1 shadow-[0_2px_10px_rgba(15,41,30,0.06)] backdrop-blur-md"
              >
                <Languages
                  className="ml-1.5 mr-0.5 h-3.5 w-3.5 shrink-0 text-daichi-forest"
                  aria-hidden="true"
                />
                {(
                  [
                    { code: "en", label: "EN" },
                    { code: "bn", label: "বাংলা" },
                  ] as const
                ).map((option) => {
                  const isSelected = language === option.code;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      onClick={() => handleLanguageChange(option.code)}
                      aria-pressed={isSelected}
                      className={`relative cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold leading-none transition-colors ${
                        isSelected
                          ? "text-white"
                          : "text-[#40564a] hover:text-[#0f291e]"
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="ledgerLangToggle"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-lg bg-daichi-forest shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-sm text-[#40564a]">{copy.subtitle}</p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchSummary(true)}
              disabled={refreshing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-warm border border-[#d6e4da] bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#1b3a2b] shadow-xs transition hover:bg-white disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>{copy.refresh}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLatestLoan(null);
                setIsLoanDrawerOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-warm border border-daichi-forest/20 bg-white/90 px-3.5 py-2 text-xs font-bold text-daichi-forest shadow-xs transition hover:bg-daichi-sand/40"
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>{copy.applyLoanBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-warm bg-daichi-forest px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-daichi-forest/90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{copy.addEntryBtn}</span>
            </button>
          </div>
        </div>

        {/* Success Banner */}
        <AnimatePresence>
          {banner && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex items-center justify-between gap-3 rounded-warm-lg bg-daichi-forest px-4 py-3 text-xs font-semibold text-white shadow-md"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>{banner}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="cursor-pointer text-emerald-200 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error Alert */}
        {error && (
          <div className="flex items-center gap-2.5 rounded-warm-lg border border-red-200 bg-red-50/90 px-4 py-3 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {error === "AUTH_REQUIRED"
                ? copy.signInRequired
                : error === "FETCH_FAILED"
                  ? copy.fetchError
                  : error}
            </span>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="glass-panel flex items-center justify-center gap-2.5 rounded-warm-lg border border-white/80 py-16 text-sm font-medium text-[#40564a]">
            <Loader2 className="h-5 w-5 animate-spin text-daichi-forest" />
            <span>{copy.loading}</span>
          </div>
        ) : summary ? (
          <>
            {/* KPI Summary Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="glass-panel rounded-warm-lg border border-white/80 p-5 shadow-glass">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#40564a]">
                    {copy.kpiRevenue}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 p-1.5 text-daichi-forest">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-2xl font-black text-daichi-forest">
                  <RollingCurrency
                    value={summary.total_revenue_bdt}
                    locale={numberLocale}
                  />
                </p>
              </div>

              <div className="glass-panel rounded-warm-lg border border-white/80 p-5 shadow-glass">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#40564a]">
                    {copy.kpiExpenses}
                  </span>
                  <span className="rounded-full bg-daichi-clay/15 p-1.5 text-daichi-clay">
                    <ArrowDownRight className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-2xl font-black text-daichi-clay">
                  <RollingCurrency
                    value={summary.total_expenses_bdt}
                    locale={numberLocale}
                  />
                </p>
              </div>

              <div className="glass-panel rounded-warm-lg border border-white/80 p-5 shadow-glass">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#40564a]">
                    {copy.kpiNetProfit}
                  </span>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-daichi-forest tabular-nums">
                    {summary.profit_margin_pct.toLocaleString(numberLocale, {
                      maximumFractionDigits: 1,
                    })}
                    % {copy.kpiMargin}
                  </span>
                </div>
                <p
                  className={`text-2xl font-black ${
                    summary.net_profit_bdt >= 0
                      ? "text-[#0f291e]"
                      : "text-daichi-clay"
                  }`}
                >
                  <RollingCurrency
                    value={summary.net_profit_bdt}
                    locale={numberLocale}
                  />
                </p>
              </div>

              <div className="glass-panel rounded-warm-lg border border-white/80 p-5 shadow-glass">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#40564a]">
                    {copy.kpiPoints}
                  </span>
                  <span className="rounded-full bg-daichi-sand/70 p-1.5 text-daichi-forest">
                    <Award className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-2xl font-black text-daichi-forest">
                  <RollingCurrency
                    value={summary.reward_points}
                    prefix=""
                    suffix={` ${copy.ptsUnit}`}
                    locale={numberLocale}
                  />
                </p>
                <p className="mt-1 text-[11px] text-[#40564a]">
                  {copy.kpiPointsSub}
                </p>
              </div>
            </div>

            {/* Micro-Loan Readiness & Expense Breakdown */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Micro-Loan Card */}
              <div className="glass-panel flex flex-col justify-between gap-4 rounded-warm-lg border border-emerald-500/20 p-6 shadow-glass lg:col-span-2">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-warm bg-daichi-forest text-emerald-300 shadow-sm">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0f291e]">
                        {copy.loanBannerTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#40564a]">
                        {copy.loanBannerDesc}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 sm:text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#40564a]">
                      {copy.eligibleUpTo}
                    </p>
                    <p className="text-2xl font-black text-daichi-forest">
                      <RollingCurrency
                        value={summary.max_loan_eligible_bdt}
                        locale={numberLocale}
                      />
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0f291e]/10 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#40564a]">
                    <Coins className="h-4 w-4 text-daichi-forest" />
                    <span>{copy.minLoanHint}</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setLatestLoan(null);
                      setIsLoanDrawerOpen(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-warm bg-daichi-forest px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-daichi-forest/90"
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    <span>{copy.openLoanDrawer}</span>
                  </button>
                </div>
              </div>

              {/* Expense Breakdown Card */}
              <div className="glass-panel rounded-warm-lg border border-white/80 p-6 shadow-glass">
                <h2 className="mb-4 text-sm font-bold text-[#0f291e]">
                  {copy.expenseBreakdownTitle}
                </h2>
                {expenseBreakdown.length === 0 ? (
                  <p className="text-xs text-[#40564a]">{copy.noExpensesYet}</p>
                ) : (
                  <div className="space-y-3">
                    {expenseBreakdown.map((item) => (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#1b3a2b]">
                            {translateCategory(item.category)}
                          </span>
                          <span className="font-bold text-[#0f291e] tabular-nums">
                            {formatCurrency(item.total)} (
                            {Math.round(item.pct).toLocaleString(numberLocale)}
                            %)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-daichi-sand/60">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, item.pct)}%` }}
                            transition={{ duration: 0.45 }}
                            className="h-full rounded-full bg-daichi-forest"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Transaction Ledger Table */}
            <div className="glass-panel overflow-hidden rounded-warm-lg border border-white/80 shadow-glass">
              <div className="flex flex-col gap-3 border-b border-[#0f291e]/10 p-5 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-daichi-forest" />
                  <h2 className="text-base font-bold text-[#0f291e]">
                    {copy.transactionsTitle}
                  </h2>
                  <span className="rounded-full bg-daichi-sand/70 px-2.5 py-0.5 text-[11px] font-bold text-daichi-forest tabular-nums">
                    {filteredEntries.length.toLocaleString(numberLocale)}{" "}
                    {copy.transactionsCount}
                  </span>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {FILTER_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-daichi-forest text-white shadow-xs"
                            : "bg-white/70 text-[#1b3a2b] hover:bg-white"
                        }`}
                      >
                        {translateCategory(cat)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredEntries.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-[#0f291e]">
                    {copy.emptyEntries}
                  </p>
                  <p className="mt-1 text-xs text-[#40564a]">
                    {copy.emptyEntriesHint}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#0f291e]/10 bg-white/50 text-xs font-semibold text-[#40564a]">
                      <tr>
                        <th className="px-5 py-3.5">{copy.colDate}</th>
                        <th className="px-5 py-3.5">{copy.colDescription}</th>
                        <th className="px-5 py-3.5">{copy.colCategory}</th>
                        <th className="px-5 py-3.5">{copy.colSource}</th>
                        <th className="px-5 py-3.5 text-right">
                          {copy.colAmount}
                        </th>
                        <th className="px-5 py-3.5 text-right">
                          {copy.colReceipt}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0f291e]/10">
                      {filteredEntries.map((entry) => {
                        const isRevenue = entry.entry_type === "revenue";
                        return (
                          <tr
                            key={entry.id}
                            className="transition hover:bg-white/60"
                          >
                            <td className="whitespace-nowrap px-5 py-3.5 text-xs text-[#40564a]">
                              {formatDate(entry.created_at)}
                            </td>
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-[#0f291e]">
                                {entry.title}
                              </p>
                              <p className="text-[11px] text-[#40564a] tabular-nums">
                                {entry.receipt_no}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <span className="rounded-full bg-daichi-sand/70 px-2.5 py-1 text-[11px] font-bold text-daichi-forest">
                                {translateCategory(entry.category)}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                  entry.source
                                    .toLowerCase()
                                    .includes("marketplace")
                                    ? "bg-emerald-500/15 text-emerald-800"
                                    : "bg-white/80 text-[#40564a]"
                                }`}
                              >
                                {translateSource(entry.source)}
                              </span>
                            </td>
                            <td
                              className={`whitespace-nowrap px-5 py-3.5 text-right font-extrabold tabular-nums ${
                                isRevenue
                                  ? "text-daichi-forest"
                                  : "text-daichi-clay"
                              }`}
                            >
                              {isRevenue ? "+" : "-"}
                              {formatCurrency(entry.amount_bdt)}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => setActiveReceipt(entry)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-warm border border-[#d6e4da] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1b3a2b] transition hover:border-daichi-forest hover:text-daichi-forest"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>{copy.inspectReceipt}</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Loan Applications History */}
            {summary.loans.length > 0 && (
              <div className="glass-panel rounded-warm-lg border border-white/80 p-5 shadow-glass">
                <h2 className="mb-3 text-sm font-bold text-[#0f291e]">
                  {copy.loansHistoryTitle}
                </h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {summary.loans.map((loan) => (
                    <div
                      key={loan.id}
                      className="flex items-center justify-between gap-3 rounded-warm border border-[#d6e4da] bg-white/80 p-4"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-daichi-forest tabular-nums">
                          {loan.reference_code}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#40564a]">
                          {formatDate(loan.created_at)} • {loan.status}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black text-[#0f291e] tabular-nums">
                          {formatCurrency(loan.requested_amount_bdt)}
                        </p>
                        <p className="text-[11px] text-[#40564a] tabular-nums">
                          {copy.repaymentLabel}:{" "}
                          {formatCurrency(loan.repayment_amount_bdt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}

        {/* Digital Receipt Modal */}
        <AnimatePresence>
          {activeReceipt && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveReceipt(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f291e]/35 p-4 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-warm-lg border border-white bg-[#FAF8F5] p-6 shadow-2xl"
              >
                <div className="flex items-start justify-between border-b border-[#0f291e]/10 pb-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-daichi-forest">
                      {copy.receiptModalTag}
                    </span>
                    <h3 className="mt-1 text-lg font-bold text-[#0f291e]">
                      {activeReceipt.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(null)}
                    className="cursor-pointer rounded-full p-1.5 text-[#40564a] hover:bg-daichi-sand/60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <dl className="mt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">{copy.receiptNoLabel}</dt>
                    <dd className="font-bold text-[#0f291e] tabular-nums">
                      {activeReceipt.receipt_no}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">{copy.receiptDateLabel}</dt>
                    <dd className="font-semibold text-[#0f291e]">
                      {formatDate(activeReceipt.created_at)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">{copy.receiptTypeLabel}</dt>
                    <dd className="font-semibold text-[#0f291e]">
                      {activeReceipt.entry_type === "revenue"
                        ? copy.typeRevenue
                        : copy.typeExpense}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">
                      {copy.receiptCategoryLabel}
                    </dt>
                    <dd className="font-semibold text-[#0f291e]">
                      {translateCategory(activeReceipt.category)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">
                      {copy.receiptSourceLabel}
                    </dt>
                    <dd className="font-semibold text-[#0f291e]">
                      {translateSource(activeReceipt.source)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#40564a]">
                      {copy.receiptPointsLabel}
                    </dt>
                    <dd className="font-bold text-daichi-forest tabular-nums">
                      +{activeReceipt.points.toLocaleString(numberLocale)}{" "}
                      {copy.ptsUnit}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex items-center justify-between border-t border-[#0f291e]/10 pt-4">
                  <span className="text-xs font-semibold text-[#40564a]">
                    {copy.receiptTotalLabel}
                  </span>
                  <span
                    className={`text-xl font-black tabular-nums ${
                      activeReceipt.entry_type === "revenue"
                        ? "text-daichi-forest"
                        : "text-daichi-clay"
                    }`}
                  >
                    {activeReceipt.entry_type === "revenue" ? "+" : "-"}
                    {formatCurrency(activeReceipt.amount_bdt)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveReceipt(null)}
                  className="mt-5 w-full cursor-pointer rounded-warm bg-daichi-forest py-2.5 text-xs font-bold text-white transition hover:bg-daichi-forest/90"
                >
                  {copy.close}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Add Manual Entry Modal */}
        <AnimatePresence>
          {isAddModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f291e]/35 p-4 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-warm-lg border border-white bg-[#FAF8F5] p-6 shadow-2xl"
              >
                <div className="flex items-start justify-between border-b border-[#0f291e]/10 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-[#0f291e]">
                      {copy.addModalTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#40564a]">
                      {copy.addModalSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="cursor-pointer rounded-full p-1.5 text-[#40564a] hover:bg-daichi-sand/60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateEntry} className="mt-4 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#1b3a2b]">
                      {copy.entryTypeLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["expense", "revenue"] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => handleEntryTypeChange(type)}
                          className={`cursor-pointer rounded-warm border py-2 text-xs font-bold transition ${
                            entryType === type
                              ? "border-daichi-forest bg-daichi-forest text-white"
                              : "border-[#d6e4da] bg-white text-[#1b3a2b]"
                          }`}
                        >
                          {type === "revenue"
                            ? copy.typeRevenue
                            : copy.typeExpense}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#1b3a2b]">
                      {copy.categoryLabel}
                    </label>
                    <select
                      value={entryCategory}
                      onChange={(e) => setEntryCategory(e.target.value)}
                      className="w-full rounded-warm border border-[#d6e4da] bg-white px-3 py-2 text-xs font-semibold text-[#0f291e] focus:border-daichi-forest focus:outline-none"
                    >
                      {(entryType === "revenue"
                        ? MANUAL_REVENUE_CATEGORIES
                        : MANUAL_EXPENSE_CATEGORIES
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {translateCategory(cat)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#1b3a2b]">
                      {copy.descriptionLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={entryTitle}
                      onChange={(e) => setEntryTitle(e.target.value)}
                      placeholder={copy.descriptionPlaceholder}
                      className="w-full rounded-warm border border-[#d6e4da] bg-white px-3 py-2 text-xs text-[#0f291e] focus:border-daichi-forest focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#1b3a2b]">
                      {copy.amountLabel}
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={entryAmount}
                      onChange={(e) => setEntryAmount(e.target.value)}
                      placeholder={copy.amountPlaceholder}
                      className="w-full rounded-warm border border-[#d6e4da] bg-white px-3 py-2 text-xs text-[#0f291e] tabular-nums focus:border-daichi-forest focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingEntry}
                    className="w-full cursor-pointer rounded-warm bg-daichi-forest py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-daichi-forest/90 disabled:opacity-60"
                  >
                    {submittingEntry ? copy.saving : copy.saveEntry}
                  </button>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Micro-Loan Slide-Over Drawer */}
        <AnimatePresence>
          {isLoanDrawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsLoanDrawerOpen(false)}
              className="fixed inset-0 z-50 flex justify-end bg-[#0f291e]/35 backdrop-blur-sm"
            >
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="h-full w-full max-w-md overflow-y-auto border-l border-white bg-[#FAF8F5] p-6 shadow-2xl md:p-8"
              >
                <div className="flex items-start justify-between border-b border-[#0f291e]/10 pb-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-daichi-forest">
                      {copy.loanDrawerTag}
                    </span>
                    <h3 className="mt-1 text-lg font-bold text-[#0f291e]">
                      {copy.loanDrawerTitle}
                    </h3>
                    <p className="mt-1 text-xs text-[#40564a]">
                      {copy.loanDrawerSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLoanDrawerOpen(false)}
                    className="cursor-pointer rounded-full p-1.5 text-[#40564a] hover:bg-daichi-sand/60"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {latestLoan ? (
                  <div className="mt-6 space-y-4 rounded-warm-lg border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-daichi-forest" />
                    <div>
                      <h4 className="text-base font-bold text-[#0f291e]">
                        {copy.loanSuccessTitle}
                      </h4>
                      <p className="mt-1 text-xs text-[#40564a]">
                        {copy.loanSuccessDesc}
                      </p>
                    </div>
                    <div className="rounded-warm bg-white p-3 text-xs">
                      <p className="font-extrabold text-daichi-forest tabular-nums">
                        {latestLoan.reference_code}
                      </p>
                      <p className="mt-1 font-bold text-[#0f291e] tabular-nums">
                        {formatCurrency(latestLoan.requested_amount_bdt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsLoanDrawerOpen(false)}
                      className="w-full cursor-pointer rounded-warm bg-daichi-forest py-2.5 text-xs font-bold text-white"
                    >
                      {copy.close}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitLoan} className="mt-6 space-y-5">
                    <div className="rounded-warm-lg border border-[#d6e4da] bg-white p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#40564a]">
                        {copy.loanLimitLabel}
                      </p>
                      <p className="mt-1 text-2xl font-black text-daichi-forest tabular-nums">
                        {formatCurrency(maxLoan)}
                      </p>
                      {summary && (
                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#0f291e]/10 pt-3 text-xs">
                          <div>
                            <p className="text-[#40564a]">
                              {copy.loanNetProfitSnapshot}
                            </p>
                            <p className="font-bold text-[#0f291e] tabular-nums">
                              {formatCurrency(summary.net_profit_bdt)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#40564a]">
                              {copy.loanMarginSnapshot}
                            </p>
                            <p className="font-bold text-[#0f291e] tabular-nums">
                              {summary.profit_margin_pct.toLocaleString(
                                numberLocale,
                                { maximumFractionDigits: 1 }
                              )}
                              %
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1b3a2b]">
                          {copy.loanAmountLabel}
                        </span>
                        <span className="text-base font-black text-daichi-forest tabular-nums">
                          {formatCurrency(loanAmount)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5000}
                        max={maxLoan}
                        step={500}
                        value={loanAmount}
                        onChange={(e) => setLoanAmount(Number(e.target.value))}
                        className="w-full cursor-pointer accent-daichi-forest"
                      />
                      <div className="flex justify-between text-[11px] text-[#40564a] tabular-nums">
                        <span>{formatCurrency(5000)}</span>
                        <span>{formatCurrency(maxLoan)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-warm border border-[#d6e4da] bg-white px-4 py-3 text-xs">
                      <span className="font-semibold text-[#40564a]">
                        {copy.loanRepaymentLabel}
                      </span>
                      <span className="text-sm font-black text-[#0f291e] tabular-nums">
                        {formatCurrency(repaymentEstimate)}
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={submittingLoan}
                      className="w-full cursor-pointer rounded-warm bg-daichi-forest py-3 text-xs font-bold text-white shadow-sm transition hover:bg-daichi-forest/90 disabled:opacity-60"
                    >
                      {submittingLoan ? copy.submittingLoan : copy.submitLoan}
                    </button>
                  </form>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}