"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import GlassCard from "../../components/ui/GlassCard";
import {
  Upload,
  ShieldCheck,
  AlertTriangle,
  Sprout,
  FlaskConical,
  Leaf,
  Loader2,
  X,
  AlertCircle,
  History,
  ArrowRight,
  UserCheck,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type TreatmentProtocol = {
  disease_label: string;
  disease_label_bn: string;
  crop_type: string;
  pathogen: string;
  severity_level: string;
  verified_dosage: string;
  verified_dosage_bn: string;
  organic_remedy: string;
  preventive_measures: string;
  source_authority: string;
};

type ScanPrediction = {
  scan_id: number;
  crop_name: string;
  predicted_label: string;
  confidence_pct: number;
  needs_agronomist_review: boolean;
  guardrail_message: string;
  treatment: TreatmentProtocol | null;
  created_at: string;
};

type ScanHistoryItem = {
  id: number;
  crop_name: string;
  image_filename: string;
  predicted_label: string;
  confidence_pct: number;
  needs_agronomist_review: boolean;
  created_at: string;
};

export default function CropScannerPage() {
  const [language, setLanguage] = useState<"en" | "bn">("en");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cropName, setCropName] = useState("BRRI Dhan-28 Rice");
  const [simulateAmbiguous, setSimulateAmbiguous] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanPrediction | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const copy =
    language === "en"
      ? {
          title: "AI Crop Health Scanner",
          subtitle: "ONNX leaf disease classification backed by a zero-hallucination BARI/BRRI treatment database.",
          uploadTitle: "Upload Leaf Photo",
          uploadSub: "Clear close-up photo of affected crop leaf (JPG or PNG)",
          cropLabel: "Crop Variety",
          ambiguousToggle: "Simulate blurry / < 75% confidence photo (Test Guardrail)",
          analyzeBtn: "Run ONNX Leaf Diagnosis",
          scanningBtn: "Running 224×224 Vision Tensor...",
          emptyState: "Select a leaf photo and run diagnosis to inspect verified treatment guidance.",
          dosageTitle: "Verified Chemical Dosage",
          organicTitle: "Organic & Field Action",
          guardrailTitle: "Low Confidence — Escalated to Agronomist",
          guardrailBody:
            "Because model confidence is below 75%, chemical pesticide/fungicide recommendations are automatically withheld to prevent misapplication. Your scan has been queued for a local DAE Agricultural Extension Officer.",
          logExpenseLink: "Log Fungicide / Input Cost in Ledger",
          historyTitle: "Recent PostgreSQL Scan Audit Log",
        }
      : {
          title: "এআই ফসল রোগ নির্ণয় স্ক্যানার",
          subtitle: "ONNX ভিশন মডেল ও যাচাইকৃত BARI/BRRI চিকিৎসা নির্দেশিকা।",
          uploadTitle: "পাতার ছবি আপলোড করুন",
          uploadSub: "আক্রান্ত পাতার স্পষ্ট ছবি দিন (JPG বা PNG)",
          cropLabel: "ফসলের জাত",
          ambiguousToggle: "অস্পষ্ট ছবি (< ৭৫% কনফিডেন্স) পরীক্ষা করুন",
          analyzeBtn: "রোগ নির্ণয় করুন",
          scanningBtn: "বিশ্লেষণ চলছে...",
          emptyState: "চিকিৎসা নির্দেশিকা দেখতে একটি পাতার ছবি আপলোড করুন।",
          dosageTitle: "অনুমোদিত ঔষধের মাত্রা",
          organicTitle: "জৈব ও মাঠ পর্যায়ের করণীয়",
          guardrailTitle: "কম কনফিডেন্স — কৃষি কর্মকর্তার পর্যালোচনায় পাঠানো হয়েছে",
          guardrailBody:
            "মডেলের নিশ্চিততা ৭৫%-এর নিচে হওয়ায় ভুল ঔষধ প্রয়োগ এড়াতে রাসায়নিক মাত্রা স্থগিত রাখা হয়েছে। স্থানীয় কৃষি সম্প্রসারণ কর্মকর্তার কাছে স্ক্যানটি পাঠানো হয়েছে।",
          logExpenseLink: "খরচ আর্থিক খাতায় লিখুন",
          historyTitle: "সাম্প্রতিক স্ক্যান তালিকা",
        };

  const fetchHistory = useCallback(async () => {
    const token = localStorage.getItem("daichi_token");
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/api/scanner/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setHistory(await res.json());
      }
    } catch {
      // Ignore silent history fetch errors
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setResult(null);
    setErrorMsg(null);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  }

  async function handleScanSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg("Please select a leaf image first.");
      return;
    }

    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setErrorMsg("Please sign in as a Farmer to run and save crop scans.");
      return;
    }

    setScanning(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append("image", selectedFile);
      formData.append("crop_name", cropName);
      formData.append("force_low_confidence", String(simulateAmbiguous));

      const res = await fetch(`${API_BASE}/api/scanner/predict`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Leaf scan failed.");

      setResult(data);
      await fetchHistory();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error analyzing leaf image.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-7 text-[#0f291e] pb-12">
        {/* Header */}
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
                  className="relative z-10 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0f291e]"
                >
                  {language === option && (
                    <motion.span
                      layoutId="scanner-language-pill"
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

        {errorMsg && (
          <div className="flex items-center justify-between gap-3 rounded-warm border border-daichi-clay/30 bg-daichi-clay/15 px-4 py-3 text-xs font-semibold text-daichi-clay">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main 2-Column Scanner Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left: Image Upload & Controls */}
          <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl">
            <form onSubmit={handleScanSubmit} className="space-y-5">
              <label className="block space-y-1.5 text-xs font-bold text-[#0f291e]">
                <span>{copy.cropLabel}</span>
                <select
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full rounded-xl border border-[#cbded0] bg-white px-3.5 py-2.5 text-sm font-medium"
                >
                  <option value="BRRI Dhan-28 Rice">BRRI Dhan-28 Rice</option>
                  <option value="Granola Red Potato">Granola Red Potato</option>
                  <option value="Boro Paddy">Boro Paddy</option>
                </select>
              </label>

              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#9ecab0] bg-white/60 p-6 text-center hover:bg-white/90 transition cursor-pointer">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Selected crop leaf preview"
                    className="max-h-52 rounded-xl object-contain shadow-sm mb-3"
                  />
                ) : (
                  <div className="h-14 w-14 rounded-full bg-[#e8f2e9] text-[#0f4935] flex items-center justify-center mb-3">
                    <Upload className="h-7 w-7" />
                  </div>
                )}
                <span className="text-sm font-bold text-[#0f291e]">
                  {selectedFile ? selectedFile.name : copy.uploadTitle}
                </span>
                <span className="text-xs text-[#52675b] mt-1">{copy.uploadSub}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label className="flex items-center gap-2.5 text-xs font-medium text-[#40564a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateAmbiguous}
                  onChange={(e) => setSimulateAmbiguous(e.target.checked)}
                  className="h-4 w-4 accent-[#0f4935] rounded"
                />
                <span>{copy.ambiguousToggle}</span>
              </label>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={scanning || !selectedFile}
                className="w-full rounded-xl bg-[#0f4935] py-3.5 text-sm font-semibold text-white shadow-md hover:bg-[#0b3d2c] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{copy.scanningBtn}</span>
                  </>
                ) : (
                  <>
                    <Sprout className="h-4 w-4" />
                    <span>{copy.analyzeBtn}</span>
                  </>
                )}
              </motion.button>
            </form>
          </GlassCard>

          {/* Right: Diagnosis & Zero-Hallucination Treatment Card */}
          <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl flex flex-col justify-between">
            {!result ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-14 text-[#52675b] space-y-3">
                <Leaf className="h-10 w-10 text-[#9ecab0]" />
                <p className="text-sm max-w-xs">{copy.emptyState}</p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Top Diagnosis Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#dce8df] pb-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#52675b]">
                      Scan #{result.scan_id} • {result.crop_name}
                    </span>
                    <h3 className="text-2xl font-black text-[#0f291e] mt-0.5">
                      {language === "bn" && result.treatment
                        ? result.treatment.disease_label_bn
                        : result.predicted_label}
                    </h3>
                    {result.treatment && (
                      <p className="text-xs text-[#52675b] mt-0.5">
                        {result.treatment.pathogen} • Severity: {result.treatment.severity_level}
                      </p>
                    )}
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${
                      result.needs_agronomist_review
                        ? "bg-amber-100 text-amber-900 border border-amber-300"
                        : "bg-emerald-500/15 text-[#0f4935]"
                    }`}
                  >
                    {result.confidence_pct.toFixed(1)}% Confidence
                  </span>
                </div>

                {/* Animated Confidence Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold text-[#52675b]">
                    <span>75% Safety Threshold</span>
                    <span>{result.confidence_pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#e6efe8] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, result.confidence_pct)}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className={`h-full rounded-full ${
                        result.needs_agronomist_review ? "bg-amber-500" : "bg-[#0f4935]"
                      }`}
                    />
                  </div>
                </div>

                {/* Guardrail Branch: < 75% Escalation vs >= 75% Verified Protocol */}
                {result.needs_agronomist_review ? (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                      <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                      <span>{copy.guardrailTitle}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-amber-950/85">
                      {copy.guardrailBody}
                    </p>
                    <div className="pt-1 inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Status: Queued for Extension Officer Review</span>
                    </div>
                  </div>
                ) : result.treatment ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#c6e4d1] bg-[#e5f5e9]/65 p-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f4935]">
                          <FlaskConical className="h-4 w-4" />
                          {copy.dosageTitle}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#17452e]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {result.treatment.source_authority}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#0f291e] font-medium">
                        {language === "bn"
                          ? result.treatment.verified_dosage_bn
                          : result.treatment.verified_dosage}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#dce8df] bg-white/80 p-4 space-y-1">
                      <p className="text-xs font-bold text-[#0f291e]">{copy.organicTitle}</p>
                      <p className="text-xs leading-relaxed text-[#40564a]">
                        {result.treatment.organic_remedy}
                      </p>
                    </div>

                    <Link
                      href="/ledger"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f4935] hover:underline pt-1"
                    >
                      <span>{copy.logExpenseLink}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : null}
              </div>
            )}
          </GlassCard>
        </div>

        {/* PostgreSQL Scan Audit History */}
        {history.length > 0 && (
          <GlassCard className="border-white/80 bg-white/65 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0f291e] mb-4">
              <History className="h-4 w-4 text-[#0f4935]" />
              <span>{copy.historyTitle}</span>
            </div>
            <div className="divide-y divide-[#e6efe8]">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#0f291e]">{item.predicted_label}</span>
                    <span className="text-[#52675b] ml-2">
                      ({item.crop_name} • {item.image_filename})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums">{item.confidence_pct.toFixed(1)}%</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        item.needs_agronomist_review
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-500/15 text-[#0f4935]"
                      }`}
                    >
                      {item.needs_agronomist_review ? "Agronomist Review" : "Verified KB"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        )}
      </div>
    </MotionConfig>
  );
}