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
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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

type WeatherMode = "live" | "cyclone" | "dry_window";

function formatBDT(amount: number): string {
  return `৳${Math.round(amount).toLocaleString("en-IN")}`;
}

export default function HarvestRiskAlertsPage() {
  const [data, setData] = useState<RiskEvaluationResponse | null>(null);
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("live");
  const [selectedListingId, setSelectedListingId] = useState<number | "custom">("custom");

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
  const [completedTasks, setCompletedTasks] = useState<Record<number, boolean>>({});
  const [loggingTaskIdx, setLoggingTaskIdx] = useState<number | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const initialLoadRef = useRef(false);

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
        bodyPayload.asking_price_per_kg = Math.max(1, Number(customPriceKg) || 45);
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
        throw new Error("Could not run meteorological risk evaluation.");
      }

      const updated: RiskEvaluationResponse = await res.json();
      setData(updated);
      setBannerMessage(
        `Saved Risk Assessment #${updated.assessment_id ?? "LIVE"} (${updated.risk_level} • ${updated.risk_score}/100) to PostgreSQL.`
      );
    } catch (err: unknown) {
      setBannerMessage(
        err instanceof Error ? err.message : "Evaluation failed."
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
      const res = await fetch(`${API_BASE}/api/risk-alerts/log-mitigation-expense`, {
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
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || "Could not log expense to ledger.");
      }
      setCompletedTasks((prev) => ({ ...prev, [idx]: true }));
      setBannerMessage(json.message);
    } catch (err: unknown) {
      setBannerMessage(
        err instanceof Error ? err.message : "Failed to sync expense."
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
      <div className="glass-panel rounded-warm-lg p-12 border border-white/80 text-center text-xs text-daichi-muted">
        Fetching live 72-hour meteorological feed &amp; PostgreSQL crop lots...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-daichi-forest/10 border border-daichi-forest/20 text-daichi-forest text-[11px] font-semibold mb-2">
            <CloudRain className="w-3.5 h-3.5" />
            <span>Deterministic Agro-Met Engine + Grounded Gemini AI</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-daichi-charcoal tracking-tight">
            AI Harvest Risk Alerts{" "}
            <span className="text-base font-medium text-daichi-muted">
              / ফসল ও আবহাওয়া ঝুঁকি পূর্বাভাস
            </span>
          </h1>
          <p className="text-xs text-daichi-muted mt-1">
            Evaluates 72-hour rainfall, wind lodging, and canopy humidity against your active harvest lots before generating bilingual mitigation steps.
          </p>
        </div>

        {/* Language & Weather Simulation Mode Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-white/75 p-1 rounded-warm border border-daichi-charcoal/10 flex items-center gap-1">
            {(
              [
                { id: "live", label: "Live 72h Forecast" },
                { id: "cyclone", label: "Simulate Squall" },
                { id: "dry_window", label: "Dry Window" },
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

          <button
            onClick={() => setLang((prev) => (prev === "en" ? "bn" : "en"))}
            className="px-3.5 py-2 rounded-warm bg-white/85 hover:bg-white border border-daichi-charcoal/15 text-xs font-bold text-daichi-forest shadow-xs transition cursor-pointer"
          >
            {lang === "en" ? "বাংলায় দেখুন" : "Switch to English"}
          </button>
        </div>
      </div>

      {/* Crop Lot / Custom Scenario Selector Bar */}
      <div className="glass-panel rounded-warm-lg p-4 border border-white/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-daichi-charcoal">
            <SlidersHorizontal className="w-4 h-4 text-daichi-forest" />
            <span>Target Harvest Lot &amp; Region Parameters</span>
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
              PostgreSQL Produce Lot
            </label>
            <select
              value={String(selectedListingId)}
              onChange={(e) => handleListingSelect(e.target.value)}
              className="w-full px-3 py-2 rounded-warm bg-white/90 border border-daichi-charcoal/15 text-xs font-semibold text-daichi-charcoal focus:outline-none focus:border-daichi-forest"
            >
              {data?.active_listings.map((lot) => (
                <option key={lot.id} value={String(lot.id)}>
                  {lot.crop_name} ({lot.quantity_kg} kg • {formatBDT(lot.total_value_bdt)}) [{lot.status}]
                </option>
              ))}
              <option value="custom">Custom Crop / District Simulation</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-daichi-muted mb-1">
              Crop Name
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
              District / Region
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
              Target Harvest Date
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
              <RefreshCw className={`w-3.5 h-3.5 ${isEvaluating ? "animate-spin" : ""}`} />
              <span>{isEvaluating ? "Evaluating..." : "Run Risk Audit"}</span>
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
                  {lang === "en" ? "72h Cumulative Rain" : "৭২ ঘণ্টার মোট বৃষ্টিপাত"}
                </p>
                <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
                  {data.telemetry.rainfall_72h_mm.toFixed(1)} mm
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  Peak Temp: {data.telemetry.max_temp_c.toFixed(1)}°C
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-sky-500/15 text-sky-800 flex items-center justify-center">
                <CloudRain className="w-5 h-5" />
              </div>
            </div>

            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {lang === "en" ? "Peak Wind Gusts" : "সর্বোচ্চ দমকা হাওয়া"}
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
                  {lang === "en" ? "Mean Canopy Humidity" : "গড় আপেক্ষিক আর্দ্রতা"}
                </p>
                <p className="text-2xl font-extrabold text-daichi-charcoal mt-0.5 tabular-nums">
                  {data.telemetry.mean_humidity_pct.toFixed(1)}%
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  Harvest in {data.days_to_harvest} days
                </p>
              </div>
              <div className="w-10 h-10 rounded-warm bg-emerald-500/15 text-daichi-forest flex items-center justify-center">
                <Droplets className="w-5 h-5" />
              </div>
            </div>

            <div className="glass-panel rounded-warm-lg p-4 border border-white/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-daichi-muted">
                  {lang === "en" ? "Lot Value Exposed" : "ঝুঁকিপূর্ণ ফসলের মূল্য"}
                </p>
                <p className="text-2xl font-extrabold text-daichi-clay mt-0.5 tabular-nums">
                  {formatBDT(data.exposed_value_bdt)}
                </p>
                <p className="text-[10px] text-daichi-muted mt-0.5">
                  Est. unmitigated loss: {formatBDT(data.at_risk_loss_bdt)}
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
                      {data.risk_level} RISK • {data.risk_score}/100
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
                    {formatBDT(data.asking_price_per_kg)}/kg) • Scheduled Harvest:{" "}
                    {data.harvest_date}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/marketplace"
                  className="px-3.5 py-2 rounded-warm bg-daichi-forest text-white text-xs font-bold flex items-center gap-1.5 hover:bg-daichi-forest/90 transition shadow-xs"
                >
                  <Store className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Dispatch Early on Marketplace</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Grounded Gemini LLM Action Advice */}
            <div className="bg-white/65 p-4 rounded-warm border border-white space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-daichi-forest">
                  <Sparkles className="w-4 h-4 text-daichi-clay" />
                  <span>
                    {lang === "en"
                      ? "AI Agrometeorologist Action Plan"
                      : "এআই কৃষি আবহাওয়া পরামর্শ"}
                  </span>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-daichi-forest/10 text-daichi-forest">
                  {data.llm_status?.startsWith("gemini_live")
                    ? `Live Gemini AI • ${data.llm_status.replace("gemini_live ", "")}`
                    : "Deterministic Rule Engine Mode"}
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
                          {item.priority}
                        </span>
                        <button
                          onClick={() =>
                            setCompletedTasks((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="text-daichi-forest cursor-pointer"
                          title="Toggle task complete"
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
                            ? "Synced to Finance Ledger"
                            : loggingTaskIdx === idx
                            ? "Syncing..."
                            : `Log ${formatBDT(item.suggested_expense_bdt)} to Ledger`}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href="/ledger"
                        className="w-full py-1.5 px-3 rounded-lg bg-white border border-daichi-charcoal/10 hover:bg-daichi-bg text-daichi-forest text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Open Finance Ledger</span>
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
                    Deterministic Rule Engine Audit Log
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-daichi-forest tabular-nums">
                  Total Score: {data.risk_score} / 100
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
                        +{rule.points_added} / {rule.max_points} pts
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-daichi-muted">
                      <span>
                        Measured: <strong className="text-daichi-charcoal">{rule.measured_value}</strong>
                      </span>
                      <span>Threshold: {rule.threshold_label}</span>
                    </div>

                    <p className="text-xs text-daichi-charcoal/90 leading-relaxed">
                      {lang === "en" ? rule.impact_summary : rule.impact_summary_bn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT (5 Cols): 72h Daily Breakdown & PostgreSQL Audit Trail */}
            <div className="lg:col-span-5 space-y-5">
              <div className="glass-panel rounded-warm-lg p-5 border border-white/80 space-y-3">
                <h3 className="text-sm font-bold text-daichi-charcoal">
                  72-Hour Daily Weather Breakdown
                </h3>
                <div className="space-y-2">
                  {data.telemetry.daily_breakdown.map((day, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-warm bg-white/70 border border-white flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-daichi-charcoal">{day.day}</span>
                      <div className="flex items-center gap-3 text-[11px] tabular-nums text-daichi-muted">
                        <span>Rain: <strong className="text-daichi-charcoal">{day.rain_mm}mm</strong></span>
                        <span>Wind: <strong className="text-daichi-charcoal">{day.wind_kmh}km/h</strong></span>
                        <span>RH: <strong className="text-daichi-charcoal">{day.humidity_pct}%</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-warm-lg p-5 border border-white/80 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-daichi-forest" />
                  <h3 className="text-sm font-bold text-daichi-charcoal">
                    PostgreSQL Risk Audit History
                  </h3>
                </div>

                {data.recent_assessments.length === 0 ? (
                  <p className="text-xs text-daichi-muted">
                    Click &ldquo;Run Risk Audit&rdquo; above to save a timestamped snapshot to PostgreSQL.
                  </p>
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
                            Mode: {item.weather_mode} • Exposed: {formatBDT(item.exposed_value_bdt)}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${riskBadgeStyle(
                            item.risk_level
                          )}`}
                        >
                          {item.risk_level} ({item.risk_score})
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