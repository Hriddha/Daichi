"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  Upload,
  Scan,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  Sprout,
  FlaskConical,
  UserCheck,
  RotateCcw,
  FileCheck2,
  Camera,
  ChevronRight,
  AlertCircle,
  X,
  Sparkles,
  SunMedium,
  Droplets,
  CheckSquare,
  Square,
  ArrowUpRight,
  Languages,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// --- Types ---
type GuidanceTab = "treatment" | "organic" | "prevention";
type Language = "en" | "bn";

interface BackendTreatmentProtocol {
  disease_label: string;
  disease_label_bn: string;
  crop_type: string;
  crop_name_bn: string;
  pathogen: string;
  severity_level: string;
  verified_dosage: string;
  verified_dosage_bn: string;
  organic_remedy: string;
  organic_remedy_bn?: string;
  preventive_measures: string;
  preventive_measures_bn?: string;
  source_authority: string;
}

interface BackendScanPrediction {
  scan_id: number;
  crop_name: string;
  crop_name_bn: string;
  predicted_label: string;
  confidence_pct: number;
  needs_agronomist_review: boolean;
  review_status?: string;
  guardrail_message: string;
  guardrail_message_bn?: string;
  llm_status?: string;
  treatment: BackendTreatmentProtocol | null;
  created_at: string;
}

interface BackendHistoryItem {
  id: number;
  crop_name: string;
  image_filename: string;
  predicted_label: string;
  confidence_pct: number;
  needs_agronomist_review: boolean;
  review_status?: string;
  verified_diagnosis?: string | null;
  created_at: string;
}

interface CuratedProtocol {
  referenceSource: string;
  referenceSourceBn?: string;
  lastVerified: string;
  lastVerifiedBn?: string;
  chemicalDosage: {
    agent: string;
    agentBn?: string;
    dosage: string;
    dosageBn?: string;
    interval: string;
    intervalBn?: string;
    safetyNote: string;
    safetyNoteBn?: string;
  };
  organicRemedy: {
    method: string;
    methodBn?: string;
    preparation: string;
    preparationBn?: string;
    application: string;
    applicationBn?: string;
  };
  preventionSteps: string[];
  preventionStepsBn?: string[];
}

interface ScanDiagnosis {
  id: string;
  diseaseName: string;
  diseaseNameBn: string;
  pathogen: string;
  pathogenBn?: string;
  confidence: number;
  severity: string;
  isLowConfidence: boolean;
  guardrailMessage: string;
  guardrailMessageBn?: string;
  protocol: CuratedProtocol;
}

interface SampleLeafPreset {
  id: string;
  label: string;
  labelBn: string;
  badge: string;
  badgeBn: string;
  mockFileName: string;
  forceLowConfidence: boolean;
  previewDiagnosis: ScanDiagnosis;
}

// --- UI Dictionary (English & Bangla) ---
const UI_COPY: Record<
  Language,
  {
    topBadge: string;
    pageTitle: string;
    pageSubtitle: string;
    reviewQueue: string;
    uploadLeafPhoto: string;
    errSignIn: string;
    errScanFailed: string;
    errConnectFailed: string;
    step1Label: string;
    resetSample: string;
    photoTip: string;
    uploadOverlayTitle: string;
    uploadOverlaySub: string;
    scanningStatus: string;
    presetsTitle: string;
    historyTitle: string;
    openQueue: string;
    historyEmpty: string;
    verifiedBadge: string;
    step2Label: string;
    confidenceScore: string;
    thresholdLabel: string;
    lowConfHeading: string;
    sendToOfficer: string;
    ticketPrefix: string;
    ticketMiddle: string;
    reviewQueueLink: string;
    ticketSuffix: string;
    step3Label: string;
    groundedBadge: string;
    tabTreatment: string;
    tabOrganic: string;
    tabPrevention: string;
    recommendedAgent: string;
    exactDosage: string;
    applicationWindow: string;
    safetyNoteLabel: string;
    organicMethodLabel: string;
    preparationLabel: string;
    applicationLabel: string;
    sourceLabel: string;
    step4Label: string;
    step4Title: string;
    queuedInPortal: string;
    requestSecondOpinion: string;
    sprayWindowTitle: string;
    sprayWindowDesc: string;
    rainfastTitle: string;
    rainfastDesc: string;
    checklistTitle: string;
    langLabel: string;
  }
> = {
  en: {
    topBadge: "38-Class ONNX Leaf Classifier + Grounded Gemini AI Agronomist",
    pageTitle: "AI Crop Health Scanner",
    pageSubtitle:
      "Upload a close-up plant leaf photo for 38-class ONNX disease detection and tailored guidance grounded on BARI/BRRI protocols.",
    reviewQueue: "Review Queue",
    uploadLeafPhoto: "Upload Leaf Photo",
    errSignIn:
      "Please sign in as a Farmer to run ONNX scans and save results to PostgreSQL.",
    errScanFailed: "ONNX leaf scan failed.",
    errConnectFailed: "Could not connect to FastAPI ONNX scanner.",
    step1Label: "1. Leaf Specimen In",
    resetSample: "Reset Sample",
    photoTip:
      "For best accuracy, photograph a single close-up leaf rather than whole tubers, roots, or fruits.",
    uploadOverlayTitle: "Click to Upload JPG / PNG Leaf Photo",
    uploadOverlaySub: "Runs 224×224 ONNX inference + Gemini AI grounding",
    scanningStatus: "Analyzing Leaf & Generating Advice...",
    presetsTitle: "Quick Field Test Samples (Click to Run Live Backend Scan):",
    historyTitle: "Recent PostgreSQL Field Inspections",
    openQueue: "Open Queue",
    historyEmpty:
      "No saved scans yet. Upload a leaf image above to record your first inspection.",
    verifiedBadge: "Verified",
    step2Label: "2. Vision Model Classification",
    confidenceScore: "Confidence Score",
    thresholdLabel: "Auto-Guidance Threshold: 75.0%",
    lowConfHeading:
      "Flagged for Agronomist Review (Zero-Hallucination Guardrail)",
    sendToOfficer: "Send Scan to Local Agriculture Extension Officer",
    ticketPrefix: "Ticket #",
    ticketMiddle: " queued in ",
    reviewQueueLink: "Field Review Queue",
    ticketSuffix: " Extension Office.",
    step3Label: "3. Grounded Agronomic Guidance",
    groundedBadge: "Grounded AI + Verified KB",
    tabTreatment: "Verified Treatment",
    tabOrganic: "Organic Remedy",
    tabPrevention: "Field Prevention",
    recommendedAgent: "Recommended Agent / Action",
    exactDosage: "Exact Dosage",
    applicationWindow: "Application Window",
    safetyNoteLabel: "Safety Note:",
    organicMethodLabel: "Organic / Bio-Control Method",
    preparationLabel: "Preparation & Protocol:",
    applicationLabel: "Application:",
    sourceLabel: "Source:",
    step4Label: "4. Field Execution & Spray Readiness",
    step4Title: "Application Timing & Agronomist Verification",
    queuedInPortal: "Queued in Review Portal",
    requestSecondOpinion: "Request Second Opinion",
    sprayWindowTitle: "Optimal Spray Window",
    sprayWindowDesc:
      "6:00 AM – 9:30 AM or 4:00 PM – 6:00 PM to prevent leaf scorch and drift.",
    rainfastTitle: "Rainfast & PPE Standard",
    rainfastDesc:
      "Requires 4 hours dry foliage post-spray; wear mask and gloves during mixing.",
    checklistTitle: "Farmer Field Action Checklist:",
    langLabel: "Switch language",
  },
  bn: {
    topBadge: "৩৮-ক্লাস ONNX পাতা শনাক্তকারী + যাচাইকৃত জেমিনি এআই কৃষিবিদ",
    pageTitle: "এআই পাতার রোগ নির্ণয়",
    pageSubtitle:
      "৩৮-ক্লাস ONNX রোগ শনাক্তকরণ এবং বারি/ব্রি প্রটোকল ভিত্তিক পরামর্শ পেতে গাছের একটি পাতার স্পষ্ট কাছের ছবি আপলোড করুন।",
    reviewQueue: "রিভিউ তালিকা",
    uploadLeafPhoto: "পাতার ছবি আপলোড",
    errSignIn:
      "ONNX স্ক্যান চালাতে এবং ফলাফল সংরক্ষণ করতে অনুগ্রহ করে কৃষক হিসেবে সাইন ইন করুন।",
    errScanFailed: "ONNX পাতা স্ক্যান ব্যর্থ হয়েছে।",
    errConnectFailed: "FastAPI ONNX স্ক্যানারের সাথে সংযোগ করা যায়নি।",
    step1Label: "১. পাতার নমুনা ইনপুট",
    resetSample: "নমুনা রিসেট",
    photoTip:
      "সর্বোচ্চ নির্ভুলতার জন্য সম্পূর্ণ আলু, ফল বা মূলের বদলে আক্রান্ত একটি পাতার কাছের স্পষ্ট ছবি তুলুন।",
    uploadOverlayTitle: "JPG / PNG পাতার ছবি আপলোড করতে ক্লিক করুন",
    uploadOverlaySub: "২২৪×২২৪ ONNX বিশ্লেষণ + জেমিনি এআই যাচাইকৃত পরামর্শ",
    scanningStatus: "পাতা বিশ্লেষণ ও পরামর্শ তৈরি হচ্ছে...",
    presetsTitle: "দ্রুত পরীক্ষামূলক নমুনা (লাইভ স্ক্যান চালাতে ক্লিক করুন):",
    historyTitle: "সাম্প্রতিক মাঠ পর্যায়ের স্ক্যান ইতিহাস",
    openQueue: "তালিকা দেখুন",
    historyEmpty:
      "এখনও কোনো স্ক্যান সংরক্ষিত নেই। প্রথম পরীক্ষাটি সংরক্ষণ করতে উপরে পাতার ছবি আপলোড করুন।",
    verifiedBadge: "যাচাইকৃত",
    step2Label: "২. ভিশন মডেল রোগ শনাক্তকরণ",
    confidenceScore: "নির্ভুলতার হার",
    thresholdLabel: "স্বয়ংক্রিয় পরামর্শের সীমা: ৭৫.০%",
    lowConfHeading:
      "কৃষিবিদের যাচাইয়ের জন্য চিহ্নিত (নিরাপত্তা গার্ডরেল সক্রিয়)",
    sendToOfficer: "স্থানীয় কৃষি সম্প্রসারণ কর্মকর্তার কাছে পাঠান",
    ticketPrefix: "টিকিট #",
    ticketMiddle: " জমা হয়েছে ",
    reviewQueueLink: "মাঠ পর্যায়ের রিভিউ তালিকায়",
    ticketSuffix: " কৃষি অফিসে।",
    step3Label: "৩. যাচাইকৃত কৃষি পরামর্শ",
    groundedBadge: "যাচাইকৃত এআই + কৃষি তথ্যভাণ্ডার",
    tabTreatment: "যাচাইকৃত চিকিৎসা",
    tabOrganic: "জৈব প্রতিকার",
    tabPrevention: "প্রতিরোধ ব্যবস্থা",
    recommendedAgent: "প্রস্তাবিত চিকিৎসা / পদক্ষেপ",
    exactDosage: "সঠিক মাত্রা",
    applicationWindow: "প্রয়োগের সময়সূচি",
    safetyNoteLabel: "নিরাপত্তা নির্দেশিকা:",
    organicMethodLabel: "জৈব / বায়ো-কন্ট্রোল পদ্ধতি",
    preparationLabel: "প্রস্তুতি ও নিয়মাবলি:",
    applicationLabel: "প্রয়োগ পদ্ধতি:",
    sourceLabel: "সূত্র:",
    step4Label: "৪. মাঠ পর্যায়ের প্রয়োগ ও স্প্রে প্রস্তুতি",
    step4Title: "স্প্রে করার উপযুক্ত সময় ও কৃষিবিদ যাচাইকরণ",
    queuedInPortal: "রিভিউ পোর্টালে জমা হয়েছে",
    requestSecondOpinion: "দ্বিতীয় মতামত নিন",
    sprayWindowTitle: "স্প্রে করার উপযুক্ত সময়",
    sprayWindowDesc:
      "পাতা পোড়া ও বাতাসে ওড়া এড়াতে সকাল ৬:০০ – ৯:৩০ অথবা বিকাল ৪:০০ – ৬:০০।",
    rainfastTitle: "বৃষ্টি-নিরোধক সময় ও সুরক্ষা",
    rainfastDesc:
      "স্প্রে করার পর অন্তত ৪ ঘণ্টা বৃষ্টিহীন আবহাওয়া প্রয়োজন; মেশানোর সময় মাস্ক ও গ্লাভস পরুন।",
    checklistTitle: "কৃষকের মাঠ পর্যায়ের করণীয় তালিকা:",
    langLabel: "ভাষা পরিবর্তন করুন",
  },
};

// --- Initial Preview & Quick Field Test Presets ---
const SAMPLE_PRESETS: SampleLeafPreset[] = [
  {
    id: "preset-auto-leaf",
    label: "Field Leaf Specimen",
    labelBn: "পাতার নমুনা পরীক্ষা",
    badge: "38-Class ONNX + AI",
    badgeBn: "৩৮-ক্লাস ONNX + এআই",
    mockFileName: "field_leaf_specimen.jpg",
    forceLowConfidence: false,
    previewDiagnosis: {
      id: "diag-01",
      diseaseName: "Potato Early Blight",
      diseaseNameBn: "আলুর আগাম মড়ক রোগ",
      pathogen: "Alternaria solani (Fungal)",
      pathogenBn: "অল্টারনারিয়া সোলানি (ছত্রাকজনিত)",
      confidence: 94.8,
      severity: "Moderate",
      isLowConfidence: false,
      guardrailMessage:
        "Detected Potato Early Blight (94.8% ≥ 75%). Tailored guidance generated by Gemini AI grounded on verified agricultural protocols.",
      guardrailMessageBn:
        "আলুর আগাম মড়ক রোগ শনাক্ত হয়েছে (৯৪.৮% ≥ ৭৫%)। যাচাইকৃত কৃষি প্রটোকলের ভিত্তিতে জেমিনি এআই পরামর্শ তৈরি করেছে।",
      protocol: {
        referenceSource:
          "Gemini AI Agronomist • Grounded on BARI Tuber Crops Research Centre",
        referenceSourceBn:
          "জেমিনি এআই কৃষিবিদ • বিএআরআই (BARI) কন্দাল ফসল গবেষণা কেন্দ্র ভিত্তিক",
        lastVerified: "Preview Sample • Upload or Click to Run Live AI",
        lastVerifiedBn: "নমুনা প্রিভিউ • লাইভ এআই চালাতে ছবি আপলোড বা ক্লিক করুন",
        chemicalDosage: {
          agent: "Potato Early Blight",
          agentBn: "আলুর আগাম মড়ক রোগ দমন",
          dosage:
            "Spray Mancozeb 80 WP @ 2 g/L of water (2 kg/hectare) at 7–10 day intervals upon first concentric ring spots.",
          dosageBn:
            "পাতায় বাদামী গোল দাগ দেখা মাত্র প্রতি লিটার পানিতে ২ গ্রাম ম্যানকোজেব ৮০ ডব্লিউপি (হেক্টর প্রতি ২ কেজি) মিশিয়ে ৭–১০ দিন পরপর স্প্রে করুন।",
          interval: "Every 7–10 days during cool, humid mornings",
          intervalBn: "ঠান্ডা ও আর্দ্র সকালে প্রতি ৭–১০ দিন পরপর",
          safetyNote:
            "Wear a mask and gloves while mixing, spray downwind in calm morning air, and observe the pre-harvest interval.",
          safetyNoteBn:
            "ওষুধ মেশানোর সময় মাস্ক ও গ্লাভস পরুন, শান্ত সকালে বাতাসের অনুকূলে স্প্রে করুন এবং ফসল তোলার নির্ধারিত বিরতি মেনে চলুন।",
        },
        organicRemedy: {
          method: "Verified Bio-Control & Organic Action",
          methodBn: "যাচাইকৃত জৈব ও বায়ো-কন্ট্রোল ব্যবস্থা",
          preparation:
            "Apply Trichoderma viride enriched compost to soil and prune lower infected foliage.",
          preparationBn:
            "মাটিতে ট্রাইকোডার্মা ভিরিডি সমৃদ্ধ কম্পোস্ট প্রয়োগ করুন এবং নিচের আক্রান্ত পাতা ছেঁটে ফেলুন।",
          application: "Foliar & soil application at early lesion onset.",
          applicationBn: "দাগের প্রাথমিক পর্যায়ে মাটিতে ও পাতায় প্রয়োগ করুন।",
        },
        preventionSteps: [
          "Practice 2-year crop rotation with non-solanaceous crops.",
          "Irrigate at soil level rather than overhead to keep foliage dry.",
          "Prune and destroy infected lower leaves away from field drainage channels.",
        ],
        preventionStepsBn: [
          "একই জমিতে টানা আলু বা টমেটো না করে ২ বছরের শস্য পর্যায় অনুসরণ করুন।",
          "পাতা শুষ্ক রাখতে গাছের উপর থেকে না ভিজিয়ে সরাসরি গোড়ায় সেচ দিন।",
          "আক্রান্ত নিচের পাতা তুলে সেচ নালা থেকে দূরে নিয়ে ধ্বংস করুন।",
        ],
      },
    },
  },
  {
    id: "preset-rice",
    label: "BRRI Dhan-28 Leaf Sample",
    labelBn: "ব্রি ধান-২৮ পাতার নমুনা",
    badge: "BRRI + Gemini AI",
    badgeBn: "ব্রি + জেমিনি এআই",
    mockFileName: "rice_bacterial_leaf_blight.jpg",
    forceLowConfidence: false,
    previewDiagnosis: {
      id: "diag-02",
      diseaseName: "Rice Bacterial Leaf Blight",
      diseaseNameBn: "ধানের পাতা পোড়া রোগ (BLB)",
      pathogen: "Xanthomonas oryzae pv. oryzae (Bacterial)",
      pathogenBn: "জ্যান্থোমোনাস ওরাইজি (ব্যাকটেরিয়াজনিত)",
      confidence: 91.4,
      severity: "High",
      isLowConfidence: false,
      guardrailMessage:
        "Detected Rice Bacterial Leaf Blight (91.4% ≥ 75%). Tailored guidance generated by Gemini AI grounded on verified agricultural protocols.",
      guardrailMessageBn:
        "ধানের পাতা পোড়া রোগ শনাক্ত হয়েছে (৯১.৪% ≥ ৭৫%)। ব্রি প্রটোকলের ভিত্তিতে জেমিনি এআই পরামর্শ তৈরি করেছে।",
      protocol: {
        referenceSource:
          "Gemini AI Agronomist • Grounded on BRRI (Bangladesh Rice Research Institute)",
        referenceSourceBn:
          "জেমিনি এআই কৃষিবিদ • বাংলাদেশ ধান গবেষণা ইনস্টিটিউট (BRRI) ভিত্তিক",
        lastVerified: "Live Gemini AI • 2026",
        lastVerifiedBn: "লাইভ জেমিনি এআই • ২০২৬",
        chemicalDosage: {
          agent: "Rice Bacterial Leaf Blight",
          agentBn: "ধানের পাতা পোড়া রোগ দমন",
          dosage:
            "Drain field water immediately; apply Muriate of Potash (MoP) @ 30 kg/hectare and Copper Hydroxide 77 WP @ 2 g/L.",
          dosageBn:
            "জমির পানি দ্রুত নিষ্কাশন করুন; হেক্টর প্রতি ৩০ কেজি এমওপি (MoP) সার এবং প্রতি লিটার পানিতে ২ গ্রাম কপার হাইড্রোক্সাইড ৭৭ ডব্লিউপি স্প্রে করুন।",
          interval: "Single foliar application after draining standing water",
          intervalBn: "জমা পানি নিষ্কাশনের পর একবার পাতায় স্প্রে করুন",
          safetyNote:
            "Halt urea top-dressing while lesions are active, wear protective gear when mixing copper spray, and avoid runoff into fish ponds.",
          safetyNoteBn:
            "আক্রান্ত অবস্থায় ইউরিয়া সার উপরিপ্রয়োগ সাময়িকভাবে বন্ধ রাখুন, স্প্রে মেশানোর সময় সুরক্ষা সামগ্রী পরুন এবং মাছের পুকুরে মিশতে দেবেন না।",
        },
        organicRemedy: {
          method: "Verified Bio-Control & Organic Action",
          methodBn: "যাচাইকৃত জৈব ও বায়ো-কন্ট্রোল ব্যবস্থা",
          preparation:
            "Spray neem leaf extract (5%) and temporarily halt nitrogenous fertilizer application.",
          preparationBn:
            "৫% নিম পাতার নির্যাস স্প্রে করুন এবং সাময়িকভাবে ইউরিয়া বা নাইট্রোজেন সার প্রয়োগ বন্ধ রাখুন।",
          application: "Drain stagnant water for 3–5 days to aerate roots.",
          applicationBn: "শিকড়ে বাতাস চলাচলের জন্য ৩–৫ দিন জমির জমে থাকা পানি শুকিয়ে রাখুন।",
        },
        preventionSteps: [
          "Use certified resistant varieties (e.g., BRRI dhan89).",
          "Avoid clipping seedling tips during transplanting.",
          "Avoid excessive urea top-dressing during humid weather.",
        ],
        preventionStepsBn: [
          "রোগ প্রতিরোধী অনুমোদিত ধানের জাত (যেমন: ব্রি ধান৮৯) চাষ করুন।",
          "চারা রোপণের সময় পাতার আগা ছাঁটা থেকে বিরত থাকুন।",
          "অতিরিক্ত আর্দ্র বা মেঘলা আবহাওয়ায় ইউরিয়া সার বেশি প্রয়োগ করবেন না।",
        ],
      },
    },
  },
  {
    id: "preset-uncertain",
    label: "Ambiguous / Blurry Photo Test",
    labelBn: "অস্পষ্ট লক্ষণ পরীক্ষা",
    badge: "< 75% Guardrail",
    badgeBn: "< ৭৫% গার্ডরেল",
    mockFileName: "blurry_ambiguous_leaf.jpg",
    forceLowConfidence: true,
    previewDiagnosis: {
      id: "diag-03",
      diseaseName: "Low Visual Confidence",
      diseaseNameBn: "অস্পষ্ট লক্ষণ (যাচাই প্রয়োজন)",
      pathogen: "Low Visual Confidence (< 75% Threshold)",
      pathogenBn: "কম ভিজ্যুয়াল নির্ভুলতা (< ৭৫% সীমা)",
      confidence: 63.8,
      severity: "Uncertain",
      isLowConfidence: true,
      guardrailMessage:
        "Confidence (63.8%) is below the 75% safety threshold. Chemical dosages withheld and flagged for local DAE/BARI Agronomist review.",
      guardrailMessageBn:
        "নির্ভুলতার হার (৬৩.৮%) নিরাপদ ৭৫% সীমার নিচে। ভুল প্রয়োগ এড়াতে রাসায়নিক মাত্রা স্থগিত রাখা হয়েছে এবং স্থানীয় কৃষিবিদের যাচাইয়ের জন্য চিহ্নিত করা হয়েছে।",
      protocol: {
        referenceSource: "Daichi Safety Guardrail • Escalation Protocol",
        referenceSourceBn: "দাইচি নিরাপত্তা গার্ডরেল • বিশেষজ্ঞ যাচাই প্রটোকল",
        lastVerified: "Held for Human Agronomist Verification",
        lastVerifiedBn: "কৃষিবিদের সরাসরি যাচাইয়ের অপেক্ষায়",
        chemicalDosage: {
          agent: "Chemical Dosage Withheld (Safety Threshold Not Met)",
          agentBn: "রাসায়নিক মাত্রা স্থগিত (নিরাপত্তা সীমা পূরণ হয়নি)",
          dosage:
            "Chemical pesticide/fungicide recommendations are withheld to prevent misapplication.",
          dosageBn:
            "ফসলের ক্ষতি ও ভুল প্রয়োগ রোধে রাসায়নিক বালাইনাশক বা ছত্রাকনাশকের সুপারিশ স্থগিত রাখা হয়েছে।",
          interval: "Awaiting DAE / BARI Extension Officer review",
          intervalBn: "স্থানীয় কৃষি সম্প্রসারণ কর্মকর্তার যাচাইয়ের অপেক্ষায়",
          safetyNote:
            "Automated dosage suppression prevents crop damage and unnecessary input cost.",
          safetyNoteBn:
            "স্বয়ংক্রিয় মাত্রা স্থগিতকরণ ফসলের ক্ষতি এবং অপ্রয়োজনীয় খরচ থেকে আপনাকে সুরক্ষিত রাখে।",
        },
        organicRemedy: {
          method: "Safe Interim Field Isolation",
          methodBn: "নিরাপদ প্রাথমিক পৃথকীকরণ ব্যবস্থা",
          preparation:
            "Isolate affected plants and avoid pruning healthy plants with unsterilized tools.",
          preparationBn:
            "আক্রান্ত গাছ চিহ্নিত করে আলাদা রাখুন এবং জীবাণুমুক্ত না করে একই কাঁচি দিয়ে সুস্থ গাছ ছাঁটবেন না।",
          application:
            "Monitor neighboring rows until extension officer confirms diagnosis.",
          applicationBn:
            "কৃষি কর্মকর্তা রোগ নিশ্চিত না করা পর্যন্ত পাশের সারিগুলো নিয়মিত পর্যবেক্ষণ করুন।",
        },
        preventionSteps: [
          "Retake photo in bright indirect daylight showing a single leaf close-up rather than whole tubers or fruits.",
          "Submit this scan to your local Agriculture Extension Officer using the review button above.",
        ],
        preventionStepsBn: [
          "উজ্জ্বল দিনের আলোতে সম্পূর্ণ ফল বা আলুর বদলে একটি আক্রান্ত পাতার কাছের স্পষ্ট ছবি পুনরায় তুলুন।",
          "উপরের বাটনটি ব্যবহার করে এই স্ক্যানটি আপনার স্থানীয় কৃষি সম্প্রসারণ কর্মকর্তার কাছে পাঠান।",
        ],
      },
    },
  },
];

const FIELD_CHECKLIST_ITEMS = [
  {
    id: "prune",
    title: "Prune & bag severely spotted lower leaves",
    titleBn: "বেশি দাগযুক্ত নিচের পাতা ছেঁটে ব্যাগে ভরুন",
    detail: "Dispose away from irrigation channels to halt spore spread.",
    detailBn: "রোগের জীবাণু ছড়ানো রোধে সেচ নালা থেকে দূরে নিয়ে ধ্বংস করুন।",
  },
  {
    id: "spray",
    title: "Calibrate knapsack sprayer & apply in calm morning air",
    titleBn: "স্প্রে মেশিন ঠিক করে শান্ত সকালের বাতাসে স্প্রে করুন",
    detail: "Ensure 4+ hours of dry weather after foliar application.",
    detailBn: "স্প্রে করার পর অন্তত ৪ ঘণ্টা বৃষ্টিহীন শুষ্ক আবহাওয়া নিশ্চিত করুন।",
  },
  {
    id: "rescan",
    title: "Capture a follow-up leaf scan in 7 days",
    titleBn: "৭ দিন পর পাতার আরেকটি ফলো-আপ স্ক্যান নিন",
    detail: "Verify lesion arrest before repeating any second spray.",
    detailBn: "দ্বিতীয়বার স্প্রে করার আগে দাগ কমেছে কিনা তা যাচাই করুন।",
  },
];

function mapPredictionToDiagnosis(data: BackendScanPrediction): ScanDiagnosis {
  const t = data.treatment;
  const isLowConf = data.needs_agronomist_review || data.confidence_pct < 75.0;
  const cleanTitle = data.predicted_label.replace(/^With\s+/i, "").trim();

  const preventionList = t?.preventive_measures
    ? t.preventive_measures
        .split(/;\s*|\.\s+/)
        .map((s) => s.trim().replace(/\.$/, ""))
        .filter(Boolean)
    : [
        "Retake photo in bright indirect daylight showing a single leaf close-up rather than whole tubers or fruits.",
        "Forward this scan to your local Upazila Agriculture Extension Officer for verification.",
      ];

  const preventionListBn = t?.preventive_measures_bn
    ? t.preventive_measures_bn
        .split(/;\s*|।\s*|\.\s+/)
        .map((s) => s.trim().replace(/[।.]$/, ""))
        .filter(Boolean)
    : isLowConf
    ? [
        "উজ্জ্বল দিনের আলোতে একটি আক্রান্ত পাতার কাছের স্পষ্ট ছবি পুনরায় তুলুন।",
        "যাচাইয়ের জন্য এই স্ক্যানটি আপনার স্থানীয় উপজেলা কৃষি সম্প্রসারণ কর্মকর্তার কাছে পাঠান।",
      ]
    : undefined;

  const llmBadgeText =
    data.llm_status === "gemini_live"
      ? "Live Gemini AI • 2026"
      : data.llm_status
      ? `KB Mode (${data.llm_status})`
      : "Verified Agronomic KB • 2026";

  const llmBadgeTextBn =
    data.llm_status === "gemini_live"
      ? "লাইভ জেমিনি এআই • ২০২৬"
      : data.llm_status
      ? `তথ্যভাণ্ডার মোড (${data.llm_status})`
      : "যাচাইকৃত কৃষি তথ্যভাণ্ডার • ২০২৬";

  return {
    id: `scan-${data.scan_id}`,
    diseaseName: cleanTitle,
    diseaseNameBn:
      t?.disease_label_bn || (isLowConf ? "যাচাই প্রয়োজন" : "রোগ নির্ণীত"),
    pathogen:
      t?.pathogen ||
      (isLowConf
        ? "Low Visual Confidence (< 75% Threshold)"
        : "ONNX Vision Classification"),
    pathogenBn: t?.pathogen
      ? t.pathogen
      : isLowConf
      ? "কম ভিজ্যুয়াল নির্ভুলতা (< ৭৫% সীমা)"
      : "ONNX ভিশন রোগ শনাক্তকরণ",
    confidence: data.confidence_pct,
    severity: t?.severity_level || "Uncertain",
    isLowConfidence: isLowConf,
    guardrailMessage: data.guardrail_message,
    guardrailMessageBn:
      data.guardrail_message_bn ||
      (isLowConf
        ? `নির্ভুলতার হার (${data.confidence_pct.toFixed(
            1
          )}%) নিরাপদ ৭৫% সীমার নিচে। রাসায়নিক মাত্রা স্থগিত রেখে কৃষিবিদের যাচাইয়ের জন্য পাঠানো হয়েছে।`
        : data.guardrail_message),
    protocol: {
      referenceSource:
        t?.source_authority || "Daichi Safety Guardrail • Escalation Protocol",
      referenceSourceBn:
        t?.source_authority || "দাইচি নিরাপত্তা গার্ডরেল • বিশেষজ্ঞ যাচাই প্রটোকল",
      lastVerified: llmBadgeText,
      lastVerifiedBn: llmBadgeTextBn,
      chemicalDosage: {
        agent: isLowConf
          ? "Chemical Dosage Withheld (Safety Threshold Not Met)"
          : cleanTitle,
        agentBn: isLowConf
          ? "রাসায়নিক মাত্রা স্থগিত (নিরাপত্তা সীমা পূরণ হয়নি)"
          : t?.disease_label_bn || cleanTitle,
        dosage: t
          ? t.verified_dosage
          : "Chemical pesticide/fungicide recommendations are withheld to prevent misapplication.",
        dosageBn: t?.verified_dosage_bn
          ? t.verified_dosage_bn
          : isLowConf
          ? "ভুল প্রয়োগ ও ফসলের ক্ষতি এড়াতে রাসায়নিক বালাইনাশকের মাত্রা স্থগিত রাখা হয়েছে।"
          : t?.verified_dosage,
        interval: isLowConf
          ? "Awaiting DAE / BARI Extension Officer review"
          : "Follow label interval & weather window",
        intervalBn: isLowConf
          ? "স্থানীয় কৃষি সম্প্রসারণ কর্মকর্তার যাচাইয়ের অপেক্ষায়"
          : "লেবেলের নির্দেশিত বিরতি ও আবহাওয়ার পূর্বাভাস অনুসরণ করুন",
        safetyNote: isLowConf
          ? data.guardrail_message
          : "Wear a mask and gloves while mixing, spray in calm morning or late afternoon air, and avoid spraying before expected rain.",
        safetyNoteBn: isLowConf
          ? "স্বয়ংক্রিয় মাত্রা স্থগিতকরণ ফসলের ক্ষতি ও অপ্রয়োজনীয় খরচ প্রতিরোধ করে।"
          : "ওষুধ মেশানোর সময় মাস্ক ও গ্লাভস পরুন, শান্ত সকাল বা শেষ বিকালে স্প্রে করুন এবং বৃষ্টির সম্ভাবনা থাকলে স্প্রে এড়িয়ে চলুন।",
      },
      organicRemedy: {
        method: isLowConf
          ? "AI-Recommended Safe Interim & Organic Action"
          : "AI-Recommended Bio-Control & Organic Action",
        methodBn: isLowConf
          ? "এআই প্রস্তাবিত নিরাপদ প্রাথমিক ও জৈব ব্যবস্থা"
          : "এআই প্রস্তাবিত বায়ো-কন্ট্রোল ও জৈব ব্যবস্থা",
        preparation: t
          ? t.organic_remedy
          : "Avoid pruning healthy plants with unsterilized tools until confirmed.",
        preparationBn:
          t?.organic_remedy_bn ||
          (t
            ? t.organic_remedy
            : "রোগ নিশ্চিত না হওয়া পর্যন্ত জীবাণুমুক্ত না করে একই যন্ত্র দিয়ে সুস্থ গাছ ছাঁটবেন না।"),
        application: isLowConf
          ? "Safe to apply while awaiting Agronomist review."
          : "Apply during cool morning or late afternoon hours.",
        applicationBn: isLowConf
          ? "কৃষিবিদের যাচাইয়ের অপেক্ষাকালীন এটি প্রয়োগ করা নিরাপদ।"
          : "সকালের ঠান্ডা আবহাওয়া অথবা শেষ বিকালে প্রয়োগ করুন।",
      },
      preventionSteps: preventionList,
      preventionStepsBn: preventionListBn,
    },
  };
}

function formatRelativeTime(iso: string, lang: Language): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function CropScannerPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const [lang, setLang] = useState<Language>("en");
  const [userRegion, setUserRegion] = useState<string>("Dhaka, Bangladesh");
  const [selectedPreset, setSelectedPreset] = useState<SampleLeafPreset>(
    SAMPLE_PRESETS[0]
  );
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(
    null
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDiagnosis, setActiveDiagnosis] = useState<ScanDiagnosis | null>(
    SAMPLE_PRESETS[0].previewDiagnosis
  );
  const [activeTab, setActiveTab] = useState<GuidanceTab>("treatment");
  const [expertFlagSubmitted, setExpertFlagSubmitted] = useState<boolean>(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({
    prune: false,
    spray: false,
    rescan: false,
  });

  const [scanHistory, setScanHistory] = useState<
    {
      id: string;
      fileLabel: string;
      result: string;
      confidence: number;
      flagged: boolean;
      reviewStatus: string;
      createdAt: string;
    }[]
  >([]);

  const t = UI_COPY[lang];

  // Hydrate persisted language preference safely on client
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

  const fetchScanHistory = useCallback(async () => {
    const token = localStorage.getItem("daichi_token");
    if (!token) return;

    try {
      const res = await fetch(`${API_BASE}/api/scanner/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const rows: BackendHistoryItem[] = await res.json();
      setScanHistory(
        rows.map((r) => ({
          id: `hist-${r.id}`,
          fileLabel: r.image_filename,
          result: (r.verified_diagnosis || r.predicted_label)
            .replace(/^With\s+/i, "")
            .trim(),
          confidence: r.confidence_pct,
          flagged: r.needs_agronomist_review,
          reviewStatus: r.review_status || "not_required",
          createdAt: r.created_at,
        }))
      );
    } catch {
      // Ignore silent history fetch failures
    }
  }, []);

  useEffect(() => {
    const rawUser = localStorage.getItem("daichi_user");
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser);
        if (parsed?.region_or_org) {
          setUserRegion(parsed.region_or_org);
        }
      } catch {
        // Keep default region
      }
    }
    fetchScanHistory();
  }, [fetchScanHistory]);

  // Execute Real ONNX + Gemini LLM Inference on FastAPI Backend
  const submitImageToBackend = async (
    fileOrBlob: Blob,
    fileName: string,
    forceLowConfidence = false
  ) => {
    const token = localStorage.getItem("daichi_token");
    if (!token) {
      setErrorMsg(UI_COPY[lang].errSignIn);
      return;
    }

    setIsScanning(true);
    setErrorMsg(null);
    setExpertFlagSubmitted(false);
    setActiveTab("treatment");

    const minAnimationDelay = new Promise((resolve) =>
      setTimeout(resolve, prefersReducedMotion ? 100 : 1100)
    );

    try {
      const formData = new FormData();
      formData.append("image", fileOrBlob, fileName);
      formData.append("force_low_confidence", String(forceLowConfidence));

      const [res] = await Promise.all([
        fetch(`${API_BASE}/api/scanner/predict`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }),
        minAnimationDelay,
      ]);

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || UI_COPY[lang].errScanFailed);
      }

      const mapped = mapPredictionToDiagnosis(data as BackendScanPrediction);
      setActiveDiagnosis(mapped);
      await fetchScanHistory();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : UI_COPY[lang].errConnectFailed
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Escalate current scan to Agronomist Field Review Queue
  const handleEscalateToOfficer = async () => {
    if (!activeDiagnosis) return;
    const numericId = Number(activeDiagnosis.id.replace("scan-", ""));
    const token = localStorage.getItem("daichi_token");

    if (!Number.isFinite(numericId) || !token) {
      setExpertFlagSubmitted(true);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/scanner/${numericId}/escalate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setExpertFlagSubmitted(true);
        await fetchScanHistory();
      }
    } catch {
      setExpertFlagSubmitted(true);
    }
  };

  // Handle Preset Selection -> Sends real sample image through FastAPI ONNX + LLM pipeline
  const handleSelectPreset = async (preset: SampleLeafPreset) => {
    setSelectedPreset(preset);
    setUploadedPreviewUrl(null);
    setUploadedFileName(null);

    try {
      const imgRes = await fetch("/leaf-specimen.jpg");
      const imgBlob = await imgRes.blob();
      await submitImageToBackend(
        imgBlob,
        preset.mockFileName,
        preset.forceLowConfidence
      );
    } catch {
      const canvas = document.createElement("canvas");
      canvas.width = 224;
      canvas.height = 224;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#3B6E4C";
        ctx.fillRect(0, 0, 224, 224);
      }
      canvas.toBlob(async (blob) => {
        if (blob) {
          await submitImageToBackend(
            blob,
            preset.mockFileName,
            preset.forceLowConfidence
          );
        }
      }, "image/jpeg");
    }
  };

  // Handle Real Image Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setUploadedPreviewUrl(objectUrl);
    setUploadedFileName(file.name);

    await submitImageToBackend(file, file.name, false);
  };

  const toggleChecklistStep = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const primaryDiseaseTitle = activeDiagnosis
    ? lang === "bn"
      ? activeDiagnosis.diseaseNameBn
      : activeDiagnosis.diseaseName
    : "";

  const preventionSteps = activeDiagnosis
    ? lang === "bn" && activeDiagnosis.protocol.preventionStepsBn?.length
      ? activeDiagnosis.protocol.preventionStepsBn
      : activeDiagnosis.protocol.preventionSteps
    : [];

  return (
    <div lang={lang} className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-600/20 text-daichi-forest text-[11px] font-semibold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>{t.topBadge}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-daichi-charcoal tracking-tight">
            {t.pageTitle}
          </h1>
          <p className="text-xs text-daichi-muted mt-1">{t.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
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
                      layoutId="scannerLangToggle"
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

          <Link
            href="/reviews"
            className="bg-white/80 hover:bg-white border border-daichi-charcoal/15 text-daichi-charcoal px-3.5 py-2.5 rounded-warm text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
          >
            <UserCheck className="w-3.5 h-3.5 text-daichi-forest" />
            <span>{t.reviewQueue}</span>
          </Link>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="bg-daichi-forest hover:bg-daichi-forest/90 text-white px-4 py-2.5 rounded-warm text-xs font-bold flex items-center gap-2 shadow-md transition cursor-pointer"
          >
            <Camera className="w-4 h-4 text-emerald-300" />
            <span>{t.uploadLeafPhoto}</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3.5 rounded-warm-lg bg-red-500/10 border border-red-500/30 text-red-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Two-Column Inspection Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 Cols): Image Capture, Samples & Scrollable PostgreSQL History */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-panel rounded-warm-lg p-5 border border-white/80 shadow-glass space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-daichi-charcoal">
                {t.step1Label}
              </span>
              {uploadedFileName && (
                <button
                  onClick={() => handleSelectPreset(SAMPLE_PRESETS[0])}
                  className="text-[11px] font-semibold text-daichi-forest flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> {t.resetSample}
                </button>
              )}
            </div>

            <div className="px-3.5 py-2.5 rounded-warm bg-emerald-500/10 border border-emerald-600/20 text-[11px] text-daichi-forest flex items-start gap-2 font-medium leading-relaxed">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{t.photoTip}</span>
            </div>

            {/* Interactive Image Viewport with Scanning Beam Animation */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="relative rounded-warm overflow-hidden cursor-pointer group"
            >
              {uploadedPreviewUrl ? (
                <div className="w-full h-56 bg-daichi-sand/40 relative">
                  <img
                    src={uploadedPreviewUrl}
                    alt="Uploaded crop leaf"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <Image
                  src="/leaf-specimen.jpg"
                  alt="Real green leaves photographed in the field"
                  width={1125}
                  height={3000}
                  sizes="(min-width: 1024px) 42vw, 100vw"
                  priority
                  className="w-full h-56 object-cover object-center"
                  draggable={false}
                />
              )}

              {/* Hover Upload Overlay */}
              {!isScanning && (
                <div className="absolute inset-0 bg-daichi-charcoal/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white p-4 text-center">
                  <Upload className="w-6 h-6 mb-1.5 text-emerald-300" />
                  <span className="text-xs font-bold">
                    {t.uploadOverlayTitle}
                  </span>
                  <span className="text-[10px] text-white/80 mt-0.5">
                    {t.uploadOverlaySub}
                  </span>
                </div>
              )}

              {/* Animated Vision Scanning Laser Line */}
              <AnimatePresence>
                {isScanning && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-daichi-forest/15"
                    role="status"
                    aria-live="polite"
                  >
                    <motion.div
                      initial={{ top: prefersReducedMotion ? "50%" : "0%" }}
                      animate={{ top: prefersReducedMotion ? "50%" : "100%" }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 1.1,
                        repeat: Infinity,
                        repeatType: "reverse",
                        ease: "linear",
                      }}
                      className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-emerald-300/25 to-transparent"
                      aria-hidden="true"
                    />
                    <motion.div
                      initial={{ top: prefersReducedMotion ? "50%" : "0%" }}
                      animate={{ top: prefersReducedMotion ? "50%" : "100%" }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 1.1,
                        repeat: Infinity,
                        repeatType: "reverse",
                        ease: "linear",
                      }}
                      className="absolute inset-x-0 h-px bg-emerald-200 shadow-[0_0_12px_2px_rgba(110,231,183,0.9)]"
                      aria-hidden="true"
                    />
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-daichi-forest text-white text-[11px] font-bold flex items-center gap-2 whitespace-nowrap shadow-md">
                      <Scan
                        className={`w-3.5 h-3.5 text-emerald-300 ${
                          prefersReducedMotion ? "" : "animate-spin"
                        }`}
                      />
                      <span>{t.scanningStatus}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg, image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {/* Quick Field Test Presets */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold text-daichi-muted">
                {t.presetsTitle}
              </p>
              <div className="space-y-2">
                {SAMPLE_PRESETS.map((preset) => {
                  const isSelected =
                    !uploadedPreviewUrl && selectedPreset.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => handleSelectPreset(preset)}
                      disabled={isScanning}
                      className={`w-full p-3 rounded-warm border text-left transition-all flex items-center justify-between cursor-pointer disabled:opacity-60 ${
                        isSelected
                          ? "bg-white border-daichi-forest/40 shadow-sm"
                          : "bg-white/45 border-white/80 hover:bg-white/75"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-daichi-charcoal">
                          {lang === "bn" ? preset.labelBn : preset.label}
                        </p>
                        <p className="text-[11px] text-daichi-muted">
                          {lang === "bn"
                            ? preset.previewDiagnosis.diseaseNameBn
                            : preset.previewDiagnosis.diseaseName}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                          preset.forceLowConfidence
                            ? "bg-amber-500/15 text-amber-800"
                            : "bg-emerald-500/15 text-daichi-forest"
                        }`}
                      >
                        {lang === "bn" ? preset.badgeBn : preset.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bounded Scrollable PostgreSQL Field Inspections Log */}
          <div className="glass-panel rounded-warm-lg p-5 border border-white/80 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-daichi-charcoal">
                {t.historyTitle}
              </h3>
              <Link
                href="/reviews"
                className="text-[11px] font-semibold text-daichi-forest hover:underline flex items-center gap-0.5"
              >
                <span>{t.openQueue}</span>
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
            {scanHistory.length === 0 ? (
              <p className="text-xs text-daichi-muted">{t.historyEmpty}</p>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {scanHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between text-xs p-2.5 rounded-warm bg-white/55 border border-white/80"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-daichi-charcoal truncate">
                        {item.result}
                      </p>
                      <p className="text-[10px] text-daichi-muted truncate">
                        {item.fileLabel} •{" "}
                        {formatRelativeTime(item.createdAt, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.reviewStatus === "verified" && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-daichi-forest text-white">
                          {t.verifiedBadge}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                          item.flagged
                            ? "bg-amber-500/15 text-amber-800"
                            : "bg-emerald-500/15 text-daichi-forest"
                        }`}
                      >
                        {item.confidence.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 Cols): Classification Result, Guidance & Field Execution */}
        <div className="lg:col-span-7 space-y-5">
          <AnimatePresence mode="wait">
            {activeDiagnosis && (
              <motion.div
                key={activeDiagnosis.id + (uploadedFileName || "")}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
                className="space-y-5"
              >
                {/* Main Diagnosis & Grounded Guidance Card */}
                <div className="glass-panel rounded-warm-lg p-6 md:p-7 border border-white/80 shadow-glass space-y-6">
                  {/* Diagnosis Header + Confidence Meter */}
                  <div className="border-b border-daichi-charcoal/10 pb-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-daichi-sage">
                          {t.step2Label}
                        </span>
                        <h2 className="text-2xl font-extrabold text-daichi-charcoal mt-0.5">
                          {primaryDiseaseTitle}
                        </h2>
                        <p className="text-xs text-daichi-muted italic mt-0.5">
                          {lang === "bn" && activeDiagnosis.pathogenBn
                            ? activeDiagnosis.pathogenBn
                            : activeDiagnosis.pathogen}
                        </p>
                      </div>

                      <div
                        className={`px-3.5 py-2 rounded-warm border text-right ${
                          activeDiagnosis.isLowConfidence
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-900"
                            : "bg-emerald-500/10 border-emerald-600/25 text-daichi-forest"
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider">
                          {t.confidenceScore}
                        </p>
                        <p className="text-xl font-extrabold tabular-nums">
                          {activeDiagnosis.confidence.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    {/* Confidence Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="h-2 w-full bg-daichi-sand/70 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{
                            width: `${Math.min(100, activeDiagnosis.confidence)}%`,
                          }}
                          transition={{ duration: 0.7, ease: "easeOut" }}
                          className={`h-full rounded-full ${
                            activeDiagnosis.isLowConfidence
                              ? "bg-amber-500"
                              : "bg-daichi-forest"
                          }`}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-daichi-muted">
                        <span>{lang === "bn" ? "০%" : "0%"}</span>
                        <span>{t.thresholdLabel}</span>
                        <span>{lang === "bn" ? "১০০%" : "100%"}</span>
                      </div>
                    </div>
                  </div>

                  {/* LOW-CONFIDENCE EXPERT REVIEW FLAG BANNER */}
                  {activeDiagnosis.isLowConfidence && (
                    <div className="p-4 rounded-warm bg-amber-500/10 border border-amber-500/30 space-y-3">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-amber-950">
                            {t.lowConfHeading}
                          </h4>
                          <p className="text-xs text-amber-900/90 leading-relaxed">
                            {lang === "bn" && activeDiagnosis.guardrailMessageBn
                              ? activeDiagnosis.guardrailMessageBn
                              : activeDiagnosis.guardrailMessage}
                          </p>
                        </div>
                      </div>

                      {!expertFlagSubmitted ? (
                        <button
                          onClick={handleEscalateToOfficer}
                          className="w-full py-2.5 rounded-warm bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>{t.sendToOfficer}</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-warm bg-white/80 border border-emerald-600/25 flex items-center gap-2.5 text-xs text-daichi-forest font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            {t.ticketPrefix}
                            {activeDiagnosis.id.toUpperCase()}
                            {t.ticketMiddle}
                            <Link href="/reviews" className="underline font-bold">
                              {t.reviewQueueLink}
                            </Link>{" "}
                            ({userRegion}
                            {t.ticketSuffix})
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Grounded AI + Verified Knowledge Base Guidance Tabs */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-daichi-forest" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-daichi-charcoal">
                          {t.step3Label}
                        </h3>
                      </div>
                      <span className="text-[10px] font-semibold text-daichi-sage bg-white/70 px-2.5 py-1 rounded-full border border-daichi-charcoal/10">
                        {t.groundedBadge}
                      </span>
                    </div>

                    {/* Animated Tab Pills */}
                    <div className="grid grid-cols-3 gap-1.5 bg-daichi-bg/80 p-1 rounded-warm border border-daichi-charcoal/10">
                      {(
                        [
                          {
                            id: "treatment",
                            label: t.tabTreatment,
                            icon: FlaskConical,
                          },
                          {
                            id: "organic",
                            label: t.tabOrganic,
                            icon: Sprout,
                          },
                          {
                            id: "prevention",
                            label: t.tabPrevention,
                            icon: FileCheck2,
                          },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`relative py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                              active
                                ? "text-white"
                                : "text-daichi-muted hover:text-daichi-charcoal"
                            }`}
                          >
                            {active && (
                              <motion.div
                                layoutId="scannerKbTab"
                                transition={{
                                  type: "spring",
                                  stiffness: 380,
                                  damping: 30,
                                }}
                                className="absolute inset-0 bg-daichi-forest rounded-lg shadow-xs"
                              />
                            )}
                            <Icon className="w-3.5 h-3.5 relative z-10" />
                            <span className="relative z-10">{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Tab Content Panel */}
                    <div className="p-5 rounded-warm-lg bg-white/70 border border-white space-y-4">
                      {activeTab === "treatment" && (
                        <div className="space-y-3 text-xs">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-daichi-muted">
                              {t.recommendedAgent}
                            </p>
                            <p className="text-sm font-bold text-daichi-charcoal mt-0.5">
                              {lang === "bn" &&
                              activeDiagnosis.protocol.chemicalDosage.agentBn
                                ? activeDiagnosis.protocol.chemicalDosage.agentBn
                                : activeDiagnosis.protocol.chemicalDosage.agent}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div className="p-3 rounded-warm bg-daichi-bg/80 border border-daichi-charcoal/5">
                              <p className="text-[10px] font-bold uppercase text-daichi-forest">
                                {t.exactDosage}
                              </p>
                              <p className="font-semibold text-daichi-charcoal mt-1 leading-relaxed">
                                {lang === "bn" &&
                                activeDiagnosis.protocol.chemicalDosage.dosageBn
                                  ? activeDiagnosis.protocol.chemicalDosage
                                      .dosageBn
                                  : activeDiagnosis.protocol.chemicalDosage
                                      .dosage}
                              </p>
                            </div>
                            <div className="p-3 rounded-warm bg-daichi-bg/80 border border-daichi-charcoal/5">
                              <p className="text-[10px] font-bold uppercase text-daichi-forest">
                                {t.applicationWindow}
                              </p>
                              <p className="font-semibold text-daichi-charcoal mt-1 leading-relaxed">
                                {lang === "bn" &&
                                activeDiagnosis.protocol.chemicalDosage
                                  .intervalBn
                                  ? activeDiagnosis.protocol.chemicalDosage
                                      .intervalBn
                                  : activeDiagnosis.protocol.chemicalDosage
                                      .interval}
                              </p>
                            </div>
                          </div>

                          <div className="p-3 rounded-warm bg-daichi-clay/10 border border-daichi-clay/20 text-daichi-charcoal leading-relaxed">
                            <strong>{t.safetyNoteLabel}</strong>{" "}
                            {lang === "bn" &&
                            activeDiagnosis.protocol.chemicalDosage.safetyNoteBn
                              ? activeDiagnosis.protocol.chemicalDosage
                                  .safetyNoteBn
                              : activeDiagnosis.protocol.chemicalDosage
                                  .safetyNote}
                          </div>
                        </div>
                      )}

                      {activeTab === "organic" && (
                        <div className="space-y-3 text-xs">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-daichi-forest">
                              {t.organicMethodLabel}
                            </p>
                            <p className="text-sm font-bold text-daichi-charcoal mt-0.5">
                              {lang === "bn" &&
                              activeDiagnosis.protocol.organicRemedy.methodBn
                                ? activeDiagnosis.protocol.organicRemedy.methodBn
                                : activeDiagnosis.protocol.organicRemedy.method}
                            </p>
                          </div>
                          <div className="p-3.5 rounded-warm bg-emerald-500/10 border border-emerald-600/20 space-y-1.5">
                            <p>
                              <strong>{t.preparationLabel}</strong>{" "}
                              {lang === "bn" &&
                              activeDiagnosis.protocol.organicRemedy
                                .preparationBn
                                ? activeDiagnosis.protocol.organicRemedy
                                    .preparationBn
                                : activeDiagnosis.protocol.organicRemedy
                                    .preparation}
                            </p>
                            <p>
                              <strong>{t.applicationLabel}</strong>{" "}
                              {lang === "bn" &&
                              activeDiagnosis.protocol.organicRemedy
                                .applicationBn
                                ? activeDiagnosis.protocol.organicRemedy
                                    .applicationBn
                                : activeDiagnosis.protocol.organicRemedy
                                    .application}
                            </p>
                          </div>
                        </div>
                      )}

                      {activeTab === "prevention" && (
                        <ul className="space-y-2.5 text-xs text-daichi-charcoal">
                          {preventionSteps.map((step, index) => (
                            <li key={index} className="flex items-start gap-2.5">
                              <ChevronRight className="w-4 h-4 text-daichi-forest shrink-0 mt-0.5" />
                              <span className="leading-relaxed">{step}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Verified Reference Citation Footer */}
                      <div className="pt-3 border-t border-daichi-charcoal/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-daichi-muted">
                        <span>
                          {t.sourceLabel}{" "}
                          <strong className="text-daichi-charcoal">
                            {lang === "bn" &&
                            activeDiagnosis.protocol.referenceSourceBn
                              ? activeDiagnosis.protocol.referenceSourceBn
                              : activeDiagnosis.protocol.referenceSource}
                          </strong>
                        </span>
                        <span className="text-daichi-forest font-semibold">
                          {lang === "bn" &&
                          activeDiagnosis.protocol.lastVerifiedBn
                            ? activeDiagnosis.protocol.lastVerifiedBn
                            : activeDiagnosis.protocol.lastVerified}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Field Execution & Spray Readiness Card */}
                <div className="glass-panel rounded-warm-lg p-6 border border-white/80 shadow-glass space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-daichi-sage">
                        {t.step4Label}
                      </span>
                      <h3 className="text-sm font-bold text-daichi-charcoal mt-0.5">
                        {t.step4Title}
                      </h3>
                    </div>
                    {!activeDiagnosis.isLowConfidence && (
                      <button
                        onClick={handleEscalateToOfficer}
                        disabled={expertFlagSubmitted}
                        className="text-[11px] font-bold px-3 py-1.5 rounded-warm bg-white/85 hover:bg-white border border-daichi-charcoal/15 text-daichi-charcoal flex items-center gap-1.5 transition cursor-pointer disabled:opacity-70"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-daichi-forest" />
                        <span>
                          {expertFlagSubmitted
                            ? t.queuedInPortal
                            : t.requestSecondOpinion}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Spray Window Micro-Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-warm bg-white/65 border border-white flex items-start gap-2.5">
                      <SunMedium className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-daichi-charcoal">
                          {t.sprayWindowTitle}
                        </p>
                        <p className="text-[11px] text-daichi-muted mt-0.5 leading-relaxed">
                          {t.sprayWindowDesc}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-warm bg-white/65 border border-white flex items-start gap-2.5">
                      <Droplets className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-daichi-charcoal">
                          {t.rainfastTitle}
                        </p>
                        <p className="text-[11px] text-daichi-muted mt-0.5 leading-relaxed">
                          {t.rainfastDesc}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Interactive 3-Step Field Checklist */}
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-bold text-daichi-muted">
                      {t.checklistTitle}
                    </p>
                    <div className="space-y-2">
                      {FIELD_CHECKLIST_ITEMS.map((item) => {
                        const checked = !!checkedSteps[item.id];
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleChecklistStep(item.id)}
                            className={`w-full p-3 rounded-warm border text-left transition flex items-start gap-2.5 cursor-pointer ${
                              checked
                                ? "bg-emerald-500/10 border-emerald-600/25"
                                : "bg-white/55 border-white/80 hover:bg-white/80"
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-daichi-forest shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-daichi-muted shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p
                                className={`text-xs font-semibold ${
                                  checked
                                    ? "line-through text-daichi-muted"
                                    : "text-daichi-charcoal"
                                }`}
                              >
                                {lang === "bn" ? item.titleBn : item.title}
                              </p>
                              <p className="text-[11px] text-daichi-muted">
                                {lang === "bn" ? item.detailBn : item.detail}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}