"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CloudRain,
  Wind,
  Droplets,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Circle,
  RefreshCw,
  ArrowUpRight,
  Wallet,
  Store,
  MapPin,
  SlidersHorizontal,
  History,
  Coins,
  Languages,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Language = "en" | "bn";
type WeatherMode = "live" | "cyclone" | "dry_window";

interface RuleAuditItem {
  rule_id: string;
  rule_name: string;
  rule_name_bn: string;
  triggered: boolean;
  measured_value: string;
  threshold_label: string;
  points_added: number;
  max_points: number;
  impact_summary: string;
  impact_summary_bn: string;
}

interface ActionChecklistItem {
  priority: "URGENT" | "RECOMMENDED" | "PREVENTIVE" | string;
  title_en: string;
  title_bn: string;
  detail_en: string;
  detail_bn: string;
  suggested_expense_bdt: number | null;
}

interface WeatherTelemetry {
  source_label: string;
  weather_mode: "live" | "cyclone" | "dry_window" | string;
  resolved_location: string;
  latitude: number;
  longitude: number;
  rainfall_72h_mm: number;
  max_wind_kmh: number;
  mean_humidity_pct: number;
  max_temp_c: number;
  daily_breakdown: {
    day: string;
    rain_mm: number;
    wind_kmh: number;
    humidity_pct: number;
  }[];
}

interface ListingSummaryItem {
  id: number;
  crop_name: string;
  quantity_kg: number;
  asking_price_per_kg: number;
  total_value_bdt: number;
  harvest_date: string;
  region: string;
  status: string;
}

interface RiskHistoryItem {
  id: number;
  crop_name: string;
  region: string;
  weather_mode: string;
  risk_score: number;
  risk_level: string;
  exposed_value_bdt: number;
  created_at: string;
}

interface RiskEvaluationResponse {
  assessment_id: number | null;
  crop_name: string;
  crop_category: string;
  region: string;
  harvest_date: string;
  days_to_harvest: number;
  quantity_kg: number;
  asking_price_per_kg: number;
  exposed_value_bdt: number;
  at_risk_loss_bdt: number;
  risk_score: number;
  risk_level: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | string;
  telemetry: WeatherTelemetry;
  rule_audit: RuleAuditItem[];
  headline_en: string;
  headline_bn: string;
  action_plan_en: string;
  action_plan_bn: string;
  checklist: ActionChecklistItem[];
  llm_status: string;
  active_listings: ListingSummaryItem[];
  recent_assessments: RiskHistoryItem[];
}

const UI_COPY: Record<
  Language,
  {
    loadingText: string;
    topBadge: string;
    pageTitle: string;
    pageSubtitle: string;
    langLabel: string;
    modeLive: string;
    modeCyclone: string;
    modeDry: string;
    paramsTitle: string;
    produceLotLabel: string;
    customSimOption: string;
    cropNameLabel: string;
    regionLabel: string;
    harvestDateLabel: string;
    evaluatingBtn: string;
    runAuditBtn: string;
    errEval: string;
    errEvalFallback: string;
    errLogExpense: string;
    errSyncExpense: string;
    rain72h: string;
    peakTemp: string;
    peakWind: string;
    meanHumidity: string;
    harvestInPrefix: string;
    harvestInSuffix: string;
    lotValueExposed: string;
    estLossPrefix: string;
    riskSuffix: string;
    scheduledHarvest: string;
    dispatchEarly: string;
    aiActionPlan: string;
    liveGeminiPrefix: string;
    ruleEngineMode: string;
    toggleTaskTitle: string;
    syncedToLedger: string;
    syncing: string;
    logToLedgerPrefix: string;
    logToLedgerSuffix: string;
    openLedger: string;
    auditLogTitle: string;
    totalScoreLabel: string;
    ptsLabel: string;
    measuredLabel: string;
    thresholdLabel: string;
    dailyBreakdownTitle: string;
    rainShort: string;
    windShort: string;
    rhShort: string;
    historyTitle: string;
    historyEmpty: string;
    modeLabel: string;
    exposedLabel: string;
    riskLevels: Record<string, string>;
    priorities: Record<string, string>;
    weatherModes: Record<string, string>;
  }
> = {
  en: {
    loadingText:
      "Fetching live 72-hour meteorological feed & PostgreSQL crop lots...",
    topBadge: "Deterministic Agro-Met Engine + Grounded Gemini AI",
    pageTitle: "AI Harvest Risk Alerts",
    pageSubtitle:
      "Evaluates 72-hour rainfall, wind lodging, and canopy humidity against your active harvest lots before generating tailored mitigation steps.",
    langLabel: "Switch language",
    modeLive: "Live 72h Forecast",
    modeCyclone: "Simulate Squall",
    modeDry: "Dry Window",
    paramsTitle: "Target Harvest Lot & Region Parameters",
    produceLotLabel: "PostgreSQL Produce Lot",
    customSimOption: "Custom Crop / District Simulation",
    cropNameLabel: "Crop Name",
    regionLabel: "District / Region",
    harvestDateLabel: "Target Harvest Date",
    evaluatingBtn: "Evaluating...",
    runAuditBtn: "Run Risk Audit",
    errEval: "Could not run meteorological risk evaluation.",
    errEvalFallback: "Evaluation failed.",
    errLogExpense: "Could not log expense to ledger.",
    errSyncExpense: "Failed to sync expense.",
    rain72h: "72h Cumulative Rain",
    peakTemp: "Peak Temp:",
    peakWind: "Peak Wind Gusts",
    meanHumidity: "Mean Canopy Humidity",
    harvestInPrefix: "Harvest in ",
    harvestInSuffix: " days",
    lotValueExposed: "Lot Value Exposed",
    estLossPrefix: "Est. unmitigated loss:",
    riskSuffix: "RISK",
    scheduledHarvest: "Scheduled Harvest:",
    dispatchEarly: "Dispatch Early on Marketplace",
    aiActionPlan: "AI Agrometeorologist Action Plan",
    liveGeminiPrefix: "Live Gemini AI",
    ruleEngineMode: "Deterministic Rule Engine Mode",
    toggleTaskTitle: "Toggle task complete",
    syncedToLedger: "Synced to Finance Ledger",
    syncing: "Syncing...",
    logToLedgerPrefix: "Log ",
    logToLedgerSuffix: " to Ledger",
    openLedger: "Open Finance Ledger",
    auditLogTitle: "Deterministic Rule Engine Audit Log",
    totalScoreLabel: "Total Score:",
    ptsLabel: "pts",
    measuredLabel: "Measured:",
    thresholdLabel: "Threshold:",
    dailyBreakdownTitle: "72-Hour Daily Weather Breakdown",
    rainShort: "Rain:",
    windShort: "Wind:",
    rhShort: "RH:",
    historyTitle: "PostgreSQL Risk Audit History",
    historyEmpty:
      'Click "Run Risk Audit" above to save a timestamped snapshot to PostgreSQL.',
    modeLabel: "Mode:",
    exposedLabel: "Exposed:",
    riskLevels: {
      CRITICAL: "CRITICAL",
      HIGH: "HIGH",
      MODERATE: "MODERATE",
      LOW: "LOW",
    },
    priorities: {
      URGENT: "URGENT",
      RECOMMENDED: "RECOMMENDED",
      PREVENTIVE: "PREVENTIVE",
    },
    weatherModes: {
      live: "live",
      cyclone: "cyclone",
      dry_window: "dry_window",
    },
  },
  bn: {
    loadingText:
      "লাইভ ৭২ ঘণ্টার আবহাওয়া তথ্য এবং ফসলের লট লোড হচ্ছে...",
    topBadge: "নির্ধারিত কৃষি-আবহাওয়া ইঞ্জিন + যাচাইকৃত জেমিনি এআই",
    pageTitle: "এআই ফসল ও আবহাওয়া ঝুঁকি পূর্বাভাস",
    pageSubtitle:
      "পরামর্শ তৈরির আগে আপনার সক্রিয় ফসলের লটের বিপরীতে ৭২ ঘণ্টার বৃষ্টিপাত, ঝড়ো হাওয়া এবং আর্দ্রতার ঝুঁকি মূল্যায়ন করে।",
    langLabel: "ভাষা পরিবর্তন করুন",
    modeLive: "লাইভ ৭২ ঘণ্টার পূর্বাভাস",
    modeCyclone: "ঝড়ো হাওয়া সিমুলেশন",
    modeDry: "শুষ্ক আবহাওয়া",
    paramsTitle: "লক্ষ্য ফসলের লট ও অঞ্চলের তথ্য",
    produceLotLabel: "সংরক্ষিত ফসলের লট",
    customSimOption: "কাস্টম ফসল / জেলা সিমুলেশন",
    cropNameLabel: "ফসলের নাম",
    regionLabel: "জেলা / অঞ্চল",
    harvestDateLabel: "সম্ভাব্য ফসল কাটার তারিখ",
    evaluatingBtn: "মূল্যায়ন চলছে...",
    runAuditBtn: "ঝুঁকি যাচাই করুন",
    errEval: "আবহাওয়া ঝুঁকি মূল্যায়ন চালানো যায়নি।",
    errEvalFallback: "মূল্যায়ন ব্যর্থ হয়েছে।",
    errLogExpense: "খরচ খাতায় যোগ করা যায়নি।",
    errSyncExpense: "খরচ সংরক্ষণ ব্যর্থ হয়েছে।",
    rain72h: "৭২ ঘণ্টার মোট বৃষ্টিপাত",
    peakTemp: "সর্বোচ্চ তাপমাত্রা:",
    peakWind: "সর্বোচ্চ দমকা হাওয়া",
    meanHumidity: "গড় আপেক্ষিক আর্দ্রতা",
    harvestInPrefix: "ফসল কাটা বাকি ",
    harvestInSuffix: " দিন",
    lotValueExposed: "ঝুঁকিপূর্ণ ফসলের মূল্য",
    estLossPrefix: "সম্ভাব্য ক্ষতি:",
    riskSuffix: "ঝুঁকি",
    scheduledHarvest: "নির্ধারিত ফসল কাটার তারিখ:",
    dispatchEarly: "মার্কেটপ্লেসে দ্রুত বিক্রি করুন",
    aiActionPlan: "এআই কৃষি আবহাওয়া পরামর্শ",
    liveGeminiPrefix: "লাইভ জেমিনি এআই",
    ruleEngineMode: "নির্ধারিত নিয়ম ইঞ্জিন মোড",
    toggleTaskTitle: "কাজ সম্পন্ন হিসেবে চিহ্নিত করুন",
    syncedToLedger: "হিসাব খাতায় সংরক্ষিত হয়েছে",
    syncing: "সংরক্ষণ হচ্ছে...",
    logToLedgerPrefix: "খাতায় যোগ করুন: ",
    logToLedgerSuffix: "",
    openLedger: "হিসাব খাতা খুলুন",
    auditLogTitle: "নির্ধারিত নিয়ম ইঞ্জিন অডিট লগ",
    totalScoreLabel: "মোট স্কোর:",
    ptsLabel: "পয়েন্ট",
    measuredLabel: "পরিমাপ:",
    thresholdLabel: "সীমা:",
    dailyBreakdownTitle: "৭২ ঘণ্টার দৈনিক আবহাওয়া বিবরণ",
    rainShort: "বৃষ্টি:",
    windShort: "বাতাস:",
    rhShort: "আর্দ্রতা:",
    historyTitle: "ঝুঁকি মূল্যায়নের ইতিহাস",
    historyEmpty:
      'ইতিহাস সংরক্ষণ করতে উপরে "ঝুঁকি যাচাই করুন" বাটনে ক্লিক করুন।',
    modeLabel: "মোড:",
    exposedLabel: "ঝুঁকিপূর্ণ মূল্য:",
    riskLevels: {
      CRITICAL: "অতি উচ্চ",
      HIGH: "উচ্চ",
      MODERATE: "মাঝারি",
      LOW: "কম",
    },
    priorities: {
      URGENT: "জরুরি",
      RECOMMENDED: "প্রস্তাবিত",
      PREVENTIVE: "সতর্কতামূলক",
    },
    weatherModes: {
      live: "লাইভ",
      cyclone: "ঝড়ো হাওয়া",
      dry_window: "শুষ্ক আবহাওয়া",
    },
  },
};

function formatBDT(amount: number): string {
  return `৳${Math.round(amount).toLocaleString("en-IN")}`;
}

export default function HarvestRiskAlertsPage() {
  const [data, setData] = useState<RiskEvaluationResponse | null>(null);
  const [lang, setLang] = useState<Language>("en");
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("live");
  const [selectedListingId, setSelectedListingId] = useState<number | "custom">(
    "custom"
  );

  // Custom simulation parameters (also auto-filled from selected listing)
  const [customCrop, setCustomCrop] = useState<string>("BRRI Dhan-28 Paddy");
  const [customRegion, setCustomRegion] = useState<string>("Bogura Sadar");
  const [customQtyKg, setCustomQtyKg] = useState<string>("1200");
  const [customPriceKg, setCustomPriceKg] = useState<string>("48");
  const [customHarvestDate, setCustomHarvestDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().split("T")[0];
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [completedTasks, setCompletedTasks] = useState<Record<number, boolean>>(
    {}
  );
  const [loggingTaskIdx, setLoggingTaskIdx] = useState<number | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const initialLoadRef = useRef(false);

  const t = UI_COPY[lang];

  // Hydrate persisted language preference shared across pages
  useEffect(() => {
    const savedLang = localStorage.getItem("daichi_lang");
    if (savedLang === "en" || savedLang === "bn") {
      setLang(savedLang);
    }
  }, []);

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
    localStorage.setItem("daichi_lang", nextLang);
  };

  const loadOverview = useCallback(async () => {
    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/risk-alerts/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json: RiskEvaluationResponse = await res.json();
      setData(json);

      if (json.active_listings.length > 0) {
        const firstOpen =
          json.active_listings.find((l) => l.status === "Open") ||
          json.active_listings[0];
        setSelectedListingId(firstOpen.id);
        setCustomCrop(firstOpen.crop_name);
        setCustomRegion(firstOpen.region);
        setCustomQtyKg(String(firstOpen.quantity_kg));
        setCustomPriceKg(String(firstOpen.asking_price_per_kg));
        setCustomHarvestDate(firstOpen.harvest_date);
      } else {
        setCustomCrop(json.crop_name);
        setCustomRegion(json.region);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    loadOverview();
  }, [loadOverview]);

  const runEvaluation = async (
    overrideMode?: WeatherMode,
    overrideListingId?: number | "custom"
  ) => {
    const token = localStorage.getItem("daichi_token");
    if (!token) return;

    const activeMode = overrideMode ?? weatherMode;
    const activeTarget = overrideListingId ?? selectedListingId;

    setIsEvaluating(true);
    setBannerMessage(null);
    setCompletedTasks({});

    try {
      const bodyPayload: Record<string, unknown> = {
        weather_mode: activeMode,
      };

      if (activeTarget !== "custom") {
        bodyPayload.listing_id = activeTarget;
      } else {
        bodyPayload.crop_name = customCrop.trim() || "BRRI Dhan-28 Paddy";
        bodyPayload.region = customRegion.trim() || "Bogura Sadar";
        bodyPayload.quantity_kg = Math.max(1, Number(customQtyKg) || 1000);
        bodyPayload.asking_price_per_kg = Math.max(
          1,
          Number(customPriceKg) || 45
        );
        bodyPayload.harvest_date = customHarvestDate;
      }

      const res = await fetch(`${API_BASE}/api/risk-alerts/evaluate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        throw new Error(UI_COPY[lang].errEval);
      }

      const updated: RiskEvaluationResponse = await res.json();
      setData(updated);
      const localizedLevel =
        UI_COPY[lang].riskLevels[updated.risk_level] || updated.risk_level;
      setBannerMessage(
        lang === "bn"
          ? `ঝুঁকি মূল্যায়ন #${updated.assessment_id ?? "LIVE"} (${localizedLevel} • ${updated.risk_score}/100) সংরক্ষিত হয়েছে।`
          : `Saved Risk Assessment #${updated.assessment_id ?? "LIVE"} (${updated.risk_level} • ${updated.risk_score}/100) to PostgreSQL.`
      );
    } catch (err: unknown) {
      setBannerMessage(
        err instanceof Error ? err.message : UI_COPY[lang].errEvalFallback
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleListingSelect = (val: string) => {
    if (val === "custom") {
      setSelectedListingId("custom");
      return;
    }
    const idNum = Number(val);
    setSelectedListingId(idNum);
    const match = data?.active_listings.find((l) => l.id === idNum);
    if (match) {
      setCustomCrop(match.crop_name);
      setCustomRegion(match.region);
      setCustomQtyKg(String(match.quantity_kg));
      setCustomPriceKg(String(match.asking_price_per_kg));
      setCustomHarvestDate(match.harvest_date);
    }
    runEvaluation(weatherMode, idNum);
  };

  const handleModeSwitch = (mode: WeatherMode) => {
    setWeatherMode(mode);
    runEvaluation(mode, selectedListingId);
  };

  const handleLogExpense = async (idx: number, item: ActionChecklistItem) => {
    if (!data || !item.suggested_expense_bdt) return;
    const token = localStorage.getItem("daichi_token");
    if (!token) return;

    setLoggingTaskIdx(idx);
    setBannerMessage(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/risk-alerts/log-mitigation-expense`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            crop_name: data.crop_name,
            action_title: item.title_en,
            amount_bdt: item.suggested_expense_bdt,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || UI_COPY[lang].errLogExpense);
      }
      setCompletedTasks((prev) => ({ ...prev, [idx]: true }));
      setBannerMessage(
        lang === "bn"
          ? `${formatBDT(item.suggested_expense_bdt)} খরচ হিসাব খাতায় সংরক্ষিত হয়েছে।`
          : json.message
      );
    } catch (err: unknown) {
      setBannerMessage(
        err instanceof Error ? err.message : UI_COPY[lang].errSyncExpense
      );
    } finally {
      setLoggingTaskIdx(null);
    }
  };

  const riskBadgeStyle = (level: string) => {
    switch (level) {
      case "CRITICAL":
        return "bg-red-700 text-white";
      case "HIGH":
        return "bg-daichi-clay text-white";
      case "MODERATE":
        return "bg-amber-500 text-amber-950";
      default:
        return "bg-daichi-forest text-white";
    }
  };

  const riskBorderAccent = (level: string) => {
    switch (level) {
      case "CRITICAL":
        return "border-l-red-700";
      case "HIGH":
        return "border-l-daichi-clay";
      case "MODERATE":
        return "border-l-amber-500";
      default:
        return "border-l-daichi-forest";
    }
  };

  if (isLoading && !data) {
    return (
      <div
        lang={lang}
        className="glass-panel rounded-warm-lg p-12 border border-white/80 text-center text-xs text-daichi-muted"
      >
        {t.loadingText}
      </div>
    );
  }

  return (
    <div lang={lang} className="space-y-6 pb-12">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-daichi-forest/10 border border-daichi-forest/20 text-daichi-forest text-[11px] font-semibold mb-2">
            <CloudRain className="w-3.5 h-3.5" />
            <span>{t.topBadge}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-daichi-charcoal tracking-tight">
            {t.pageTitle}
          </h1>
          <p className="text-xs text-daichi-muted mt-1">{t.pageSubtitle}</p>
        </div>

        {/* Weather Simulation Mode Pills & EN / বাংলা Language Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-white/75 p-1 rounded-warm border border-daichi-charcoal/10 flex items-center gap-1">
            {(
              [
                { id: "live", label: t.modeLive },
                { id: "cyclone", label: t.modeCyclone },
                { id: "dry_window", label: t.modeDry },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => handleModeSwitch(m.id)}
                disabled={isEvaluating}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  weatherMode === m.id
                    ? "bg-daichi-forest text-white shadow-xs"
                    : "text-daichi-muted hover:text-daichi-charcoal"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* English / Bangla Switcher */}
          <div
            role="group"
            aria-label={t.langLabel}
            className="inline-flex items-center gap-1 p-1 rounded-warm bg-white/80 border border-daichi-charcoal/15 shadow-xs"
          >
            <Languages className="w-3.5 h-3.5 text-daichi-forest ml-1.5 mr-0.5 shrink-0" />
            {(
              [
                { code: "en", label: "EN" },
                { code: "bn", label: "বাংলা" },
              ] as const
            ).map((option) => {
              const isSelected = lang === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  onClick={() => handleLanguageChange(option.code)}
                  aria-pressed={isSelected}
                  className={`relative px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? "text-white"
                      : "text-daichi-muted hover:text-daichi-charcoal"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="riskAlertLangToggle"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 bg-daichi-forest rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Crop Lot / Custom Scenario Selector Bar */}
      <div className="glass-panel rounded-warm-lg p-4 border border-white/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-daichi-charcoal">
            <SlidersHorizontal className="w-4 h-4 text-daichi-forest" />
            <span>{t.paramsTitle}</span>
          </div>
          {data && (
            <span className="text-[11px] text-daichi-muted flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-daichi-forest" />
              <span>{data.telemetry.resolved_location}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-daichi-muted mb-1">
              {t.produceLotLabel}
            </label>
            <select
              value={String(selectedListingId)}
              onChange={(e) => handleListingSelect(e.target.value)}
              className="w-full px-3 py-2 rounded-warm bg-white/90 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal focus:outline-none focus:border-daichi-forest"
            >
              {data?.active_listings.map((lot) => (
                <option key={lot.id} value={String(lot.id)}>
                  {lot.crop_name} ({lot.quantity_kg} kg •{" "}
                  {formatBDT(lot.total_value_bdt)}) [{lot.status}]
                </option>
              ))}
              <option value="custom">{t.customSimOption}</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-daichi-muted mb-1">
              {t.cropNameLabel}
            </label>
            <input
              type="text"
              value={customCrop}
              disabled={selectedListingId !== "custom"}
              onChange={(e) => setCustomCrop(e.target.value)}
              className="w-full px-3 py-2 rounded-warm bg-white/90 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal disabled:opacity-65"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-daichi-muted mb-1">
              {t.regionLabel}
            </label>
            <input
              type="text"
              value={customRegion}
              disabled={selectedListingId !== "custom"}
              onChange={(e) => setCustomRegion(e.target.value)}
              className="w-full px-3 py-2 rounded-warm bg-white/90 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal disabled:opacity-65"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-daichi-muted mb-1">
              {t.harvestDateLabel}
            </label>
            <input
              type="date"
              value={customHarvestDate}
              disabled={selectedListingId !== "custom"}
              onChange={(e) => setCustomHarvestDate(e.target.value)}
              className="w-full px-3 py-2 rounded-warm bg-white/90 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal disabled:opacity-65"
            />
          </div>

          <div>
            <button
              onClick={() => runEvaluation()}
              disabled={isEvaluating}
              className="w-full bg-daichi-forest hover:bg-daichi-forest/90 text-white px-4 py-2 rounded-warm text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isEvaluating ? "animate-spin" : ""}`}
              />
              <span>{isEvaluating ? t.evaluatingBtn : t.runAuditBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div className="p-3.5 rounded-warm-lg bg-emerald-500/15 border border-emerald-600/30 text-daichi-forest text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {data && (
        <>
          {/* 4-Card Meteorological & Financial Exposure Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {t.rain72h}
                </p>
                <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
                  {data.telemetry.rainfall_72h_mm.toFixed(1)} mm
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  {t.peakTemp} {data.telemetry.max_temp_c.toFixed(1)}°C
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-sky-500/15 text-sky-800 flex items-center justify-center">
                <CloudRain className="w-5 h-5" />
              </div>
            </div>

            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {t.peakWind}
                </p>
                <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
                  {data.telemetry.max_wind_kmh.toFixed(1)} km/h
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  {data.crop_category}
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-amber-500/15 text-amber-800 flex items-center justify-center">
                <Wind className="w-5 h-5" />
              </div>
            </div>

            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {t.meanHumidity}
                </p>
                <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
                  {data.telemetry.mean_humidity_pct.toFixed(1)}%
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  {t.harvestInPrefix}
                  {data.days_to_harvest}
                  {t.harvestInSuffix}
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-emerald-500/15 text-daichi-forest flex items-center justify-center">
                <Droplets className="w-5 h-5" />
              </div>
            </div>

            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {t.lotValueExposed}
                </p>
                <p className="text-2xl font-extrabold text-daichi-clay mt-0.5 tabular-nums">
                  {formatBDT(data.exposed_value_bdt)}
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  {t.estLossPrefix} {formatBDT(data.at_risk_loss_bdt)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-daichi-clay/15 text-daichi-clay flex items-center justify-center">
                <Coins className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Priority Alert & Gemini Action Plan Banner */}
          <motion.div
            key={`${data.crop_name}-${data.risk_score}-${data.telemetry.weather_mode}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`glass-panel rounded-warm-lg p-6 border border-white/80 border-l-4 ${riskBorderAccent(
              data.risk_level
            )} shadow-glass space-y-5`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-warm bg-daichi-clay/10 text-daichi-clay shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-extrabold tracking-wide ${riskBadgeStyle(
                        data.risk_level
                      )}`}
                    >
                      {t.riskLevels[data.risk_level] || data.risk_level}{" "}
                      {t.riskSuffix} • {data.risk_score}/100
                    </span>
                    <span className="text-[11px] text-daichi-muted font-medium">
                      {data.telemetry.source_label}
                    </span>
                  </div>
                  <h2 className="text-lg md:text-xl font-extrabold text-daichi-charcoal mt-1.5">
                    {lang === "en" ? data.headline_en : data.headline_bn}
                  </h2>
                  <p className="text-xs text-daichi-muted mt-0.5">
                    {data.crop_name} ({data.quantity_kg.toLocaleString()} kg @{" "}
                    {formatBDT(data.asking_price_per_kg)}/kg) •{" "}
                    {t.scheduledHarvest} {data.harvest_date}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/marketplace"
                  className="px-3.5 py-2 rounded-warm bg-daichi-forest text-white text-xs font-bold flex items-center gap-1.5 hover:bg-daichi-forest/90 transition shadow-xs"
                >
                  <Store className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{t.dispatchEarly}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Grounded Gemini LLM Action Advice */}
            <div className="bg-white/65 p-4 rounded-warm border border-white space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-daichi-forest">
                  <Sparkles className="w-4 h-4 text-daichi-clay" />
                  <span>{t.aiActionPlan}</span>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-daichi-forest/10 text-daichi-forest">
                  {data.llm_status?.startsWith("gemini_live")
                    ? `${t.liveGeminiPrefix} • ${data.llm_status.replace(
                        "gemini_live ",
                        ""
                      )}`
                    : t.ruleEngineMode}
                </span>
              </div>
              <p className="text-xs md:text-sm text-daichi-charcoal leading-relaxed">
                {lang === "en" ? data.action_plan_en : data.action_plan_bn}
              </p>
            </div>

            {/* 3-Step Prioritized Field Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {data.checklist.map((item, idx) => {
                const isDone = !!completedTasks[idx];
                return (
                  <div
                    key={idx}
                    className={`p-4 rounded-warm border transition flex flex-col justify-between gap-3 ${
                      isDone
                        ? "bg-emerald-500/10 border-emerald-600/30"
                        : "bg-white/75 border-white"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            item.priority === "URGENT"
                              ? "bg-daichi-clay/15 text-daichi-clay"
                              : "bg-daichi-forest/10 text-daichi-forest"
                          }`}
                        >
                          {t.priorities[item.priority] || item.priority}
                        </span>
                        <button
                          onClick={() =>
                            setCompletedTasks((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="text-daichi-forest cursor-pointer"
                          title={t.toggleTaskTitle}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Circle className="w-4 h-4 text-daichi-muted" />
                          )}
                        </button>
                      </div>
                      <h3 className="text-xs font-bold text-daichi-charcoal">
                        {lang === "en" ? item.title_en : item.title_bn}
                      </h3>
                      <p className="text-[11px] text-daichi-muted leading-relaxed">
                        {lang === "en" ? item.detail_en : item.detail_bn}
                      </p>
                    </div>

                    {item.suggested_expense_bdt ? (
                      <button
                        onClick={() => handleLogExpense(idx, item)}
                        disabled={loggingTaskIdx === idx || isDone}
                        className="w-full py-1.5 px-3 rounded-lg bg-daichi-sand/60 hover:bg-daichi-sand text-daichi-charcoal text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                      >
                        <Wallet className="w-3.5 h-3.5 text-daichi-forest" />
                        <span>
                          {isDone
                            ? t.syncedToLedger
                            : loggingTaskIdx === idx
                            ? t.syncing
                            : `${t.logToLedgerPrefix}${formatBDT(
                                item.suggested_expense_bdt
                              )}${t.logToLedgerSuffix}`}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href="/ledger"
                        className="w-full py-1.5 px-3 rounded-lg bg-white border border-daichi-charcoal/10 hover:bg-daichi-bg text-daichi-forest text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>{t.openLedger}</span>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Bottom Split: Deterministic Rule Audit Log + 3-Day Forecast & History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT (7 Cols): Deterministic Meteorological Rule Audit */}
            <div className="lg:col-span-7 glass-panel rounded-warm-lg p-5 border border-white/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-daichi-forest" />
                  <h3 className="text-sm font-bold text-daichi-charcoal">
                    {t.auditLogTitle}
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-daichi-forest tabular-nums">
                  {t.totalScoreLabel} {data.risk_score} / 100
                </span>
              </div>

              <div className="space-y-3">
                {data.rule_audit.map((rule) => (
                  <div
                    key={rule.rule_id}
                    className={`p-3.5 rounded-warm border ${
                      rule.triggered
                        ? "bg-amber-500/10 border-amber-500/30"
                        : "bg-white/60 border-white"
                    } space-y-1.5`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-daichi-charcoal text-white">
                          {rule.rule_id}
                        </span>
                        <span className="text-xs font-bold text-daichi-charcoal">
                          {lang === "en" ? rule.rule_name : rule.rule_name_bn}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold tabular-nums text-daichi-forest">
                        +{rule.points_added} / {rule.max_points} {t.ptsLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-daichi-muted">
                      <span>
                        {t.measuredLabel}{" "}
                        <strong className="text-daichi-charcoal">
                          {rule.measured_value}
                        </strong>
                      </span>
                      <span>
                        {t.thresholdLabel} {rule.threshold_label}
                      </span>
                    </div>

                    <p className="text-xs text-daichi-charcoal/90 leading-relaxed">
                      {lang === "en"
                        ? rule.impact_summary
                        : rule.impact_summary_bn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT (5 Cols): 72h Daily Breakdown & PostgreSQL Audit Trail */}
            <div className="lg:col-span-5 space-y-5">
              <div className="glass-panel rounded-warm-lg p-5 border border-white/80 space-y-3">
                <h3 className="text-sm font-bold text-daichi-charcoal">
                  {t.dailyBreakdownTitle}
                </h3>
                <div className="space-y-2">
                  {data.telemetry.daily_breakdown.map((day, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-warm bg-white/70 border border-white flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-daichi-charcoal">
                        {day.day}
                      </span>
                      <div className="flex items-center gap-3 text-[11px] tabular-nums text-daichi-muted">
                        <span>
                          {t.rainShort}{" "}
                          <strong className="text-daichi-charcoal">
                            {day.rain_mm}mm
                          </strong>
                        </span>
                        <span>
                          {t.windShort}{" "}
                          <strong className="text-daichi-charcoal">
                            {day.wind_kmh}km/h
                          </strong>
                        </span>
                        <span>
                          {t.rhShort}{" "}
                          <strong className="text-daichi-charcoal">
                            {day.humidity_pct}%
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-warm-lg p-5 border border-white/80 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-daichi-forest" />
                  <h3 className="text-sm font-bold text-daichi-charcoal">
                    {t.historyTitle}
                  </h3>
                </div>

                {data.recent_assessments.length === 0 ? (
                  <p className="text-xs text-daichi-muted">{t.historyEmpty}</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {data.recent_assessments.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-warm bg-white/65 border border-white flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-daichi-charcoal truncate">
                            {item.crop_name} • {item.region}
                          </p>
                          <p className="text-[10px] text-daichi-muted">
                            {t.modeLabel}{" "}
                            {t.weatherModes[item.weather_mode] ||
                              item.weather_mode}{" "}
                            • {t.exposedLabel}{" "}
                            {formatBDT(item.exposed_value_bdt)}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${riskBadgeStyle(
                            item.risk_level
                          )}`}
                        >
                          {t.riskLevels[item.risk_level] || item.risk_level} (
                          {item.risk_score})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}