"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion, type Variants } from "framer-motion";
import GlassCard from "../../components/ui/GlassCard";
import {
  Tag,
  Calendar,
  ArrowUpRight,
  Check,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  X,
  MapPin,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Gavel,
  LocateFixed,
  Store,
  Globe,
  RefreshCw,
  Search,
  Radio,
  Sparkles,
  Languages,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Language = "en" | "bn";

type Bid = {
  id: number;
  bidder_id: number;
  bidder_name: string;
  offered_price_per_kg: number;
  status: string;
};

type Listing = {
  id: number;
  farmer_id: number;
  farmer_name: string;
  region: string;
  crop_name: string;
  quantity_kg: number;
  asking_price_per_kg: number;
  harvest_date: string;
  grade: string;
  status: string;
  top_bid: number | null;
  bids_count: number;
  bids: Bid[];
};

type LivePriceItem = {
  id: number;
  commodity_name: string;
  commodity_name_bn?: string | null;
  category: string;
  unit: string;
  min_price_bdt: number;
  max_price_bdt: number;
  midpoint_bdt: number;
  change_pct: number;
  image_key: string;
  source: string;
  market_region: string;
  updated_at: string;
};

type StoredUser = {
  id: number | string;
  full_name: string;
  email: string;
  role: "farmer" | "bidder" | "agronomist";
  region_or_org?: string;
};

type PriceSignalKey = "above" | "below" | "fair";

const listingVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

const CROP_VISUAL_META: Record<
  string,
  { bg: string; accent: string; label: string; labelBn: string; emoji: string }
> = {
  rice: { bg: "from-amber-100 via-yellow-50 to-emerald-100", accent: "#92400e", label: "Paddy & Rice", labelBn: "ধান ও চাল", emoji: "🌾" },
  grain: { bg: "from-orange-100 via-amber-50 to-yellow-100", accent: "#9a3412", label: "Grains & Flour", labelBn: "শস্য ও আটা", emoji: "🫓" },
  lentil: { bg: "from-yellow-100 via-amber-50 to-orange-100", accent: "#854d0e", label: "Pulses & Daal", labelBn: "ডাল জাতীয়", emoji: "🫘" },
  potato: { bg: "from-stone-200 via-amber-50 to-orange-100", accent: "#78350f", label: "Root Crops", labelBn: "আলু ও কন্দ", emoji: "🥔" },
  onion: { bg: "from-rose-100 via-pink-50 to-amber-50", accent: "#9f1239", label: "Bulb Spices", labelBn: "পেঁয়াজ ও মসলা", emoji: "🧅" },
  garlic: { bg: "from-slate-100 via-stone-50 to-amber-50", accent: "#475569", label: "Garlic", labelBn: "রসুন", emoji: "🧄" },
  ginger: { bg: "from-amber-100 via-orange-50 to-stone-100", accent: "#92400e", label: "Ginger", labelBn: "আদা", emoji: "🫚" },
  chili: { bg: "from-emerald-100 via-lime-50 to-rose-100", accent: "#166534", label: "Fresh Chili", labelBn: "কাঁচা মরিচ", emoji: "🌶️" },
  vegetable: { bg: "from-emerald-100 via-green-50 to-teal-100", accent: "#065f46", label: "Vegetables", labelBn: "শাকসবজি", emoji: "🥬" },
  oil: { bg: "from-yellow-100 via-amber-100 to-lime-50", accent: "#854d0e", label: "Edible Oil", labelBn: "ভোজ্য তেল", emoji: "🫒" },
  sugar: { bg: "from-sky-50 via-stone-50 to-amber-50", accent: "#0f766e", label: "Sugar & Gur", labelBn: "চিনি ও গুড়", emoji: "🧂" },
  salt: { bg: "from-cyan-50 via-slate-50 to-white", accent: "#0e7490", label: "Essentials", labelBn: "নিত্যপ্রয়োজনীয়", emoji: "🧂" },
  poultry: { bg: "from-orange-100 via-amber-50 to-rose-50", accent: "#9a3412", label: "Poultry", labelBn: "পোল্ট্রি", emoji: "🍗" },
  egg: { bg: "from-amber-100 via-orange-50 to-yellow-50", accent: "#92400e", label: "Farm Eggs", labelBn: "খামারের ডিম", emoji: "🥚" },
  meat: { bg: "from-rose-100 via-red-50 to-amber-50", accent: "#991b1b", label: "Livestock", labelBn: "প্রাণিসম্পদ", emoji: "🥩" },
  harvest: { bg: "from-emerald-100 via-teal-50 to-amber-50", accent: "#0f291e", label: "Fresh Harvest", labelBn: "তাজা ফসল", emoji: "🌿" },
};

function inferCropKey(name: string): string {
  const n = name.toLowerCase();
  if (/(rice|aman|boro|dhan|paddy|miniket|chal)/.test(n)) return "rice";
  if (/(ata|atta|flour|wheat|maize)/.test(n)) return "grain";
  if (/(daal|dal|mung|masur|lentil|gram|chola|pulse)/.test(n)) return "lentil";
  if (/(potato|alu)/.test(n)) return "potato";
  if (/(onion|peyaj)/.test(n)) return "onion";
  if (/(garlic|roshun)/.test(n)) return "garlic";
  if (/(ginger|ada)/.test(n)) return "ginger";
  if (/(chili|chilli|morich)/.test(n)) return "chili";
  if (/(tomato|brinjal|begun|cabbage|veg)/.test(n)) return "vegetable";
  if (/(oil|soybean|mustard)/.test(n)) return "oil";
  if (n.includes("sugar")) return "sugar";
  if (n.includes("salt")) return "salt";
  if (/(hen|chicken|poultry)/.test(n)) return "poultry";
  if (n.includes("egg")) return "egg";
  if (/(beef|mutton|meat|fish)/.test(n)) return "meat";
  return "harvest";
}

function formatHarvestDate(date: string, lang: Language) {
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatSyncTime(iso: string, lang: Language) {
  if (!iso) return lang === "bn" ? "এইমাত্র" : "Just now";
  try {
    return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-BD", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return lang === "bn" ? "এইমাত্র" : "Just now";
  }
}

function getPriceSignal(
  price: number,
  benchmark: LivePriceItem | null
): PriceSignalKey | null {
  if (!benchmark) return null;
  if (price > benchmark.max_price_bdt) return "above";
  if (price < benchmark.min_price_bdt) return "below";
  return "fair";
}

function CropPhotoBanner({
  imageKey,
  title,
  badgeText,
  language,
}: {
  imageKey: string;
  title: string;
  badgeText?: string;
  language: Language;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = CROP_VISUAL_META[imageKey] || CROP_VISUAL_META.harvest;

  useEffect(() => {
    setImgFailed(false);
  }, [imageKey]);

  return (
    <div
      className={`relative h-36 overflow-hidden rounded-2xl border border-white/80 bg-gradient-to-br ${meta.bg}`}
    >
      {!imgFailed ? (
        <img
          src={`/crops/${imageKey}.jpg`}
          alt={title}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="relative flex h-full w-full flex-col items-center justify-center p-4 text-center">
          <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/45 blur-xl" />
          <div className="absolute -bottom-6 -left-6 h-20 w-20 rounded-full bg-white/45 blur-xl" />
          <span className="text-4xl drop-shadow-sm" role="img" aria-label={title}>
            {meta.emoji}
          </span>
          <span
            className="mt-2 rounded-full bg-white/75 px-3 py-0.5 text-[11px] font-bold tracking-wide backdrop-blur-sm"
            style={{ color: meta.accent }}
          >
            {language === "bn" ? meta.labelBn : meta.label}
          </span>
        </div>
      )}

      {badgeText && (
        <span className="absolute left-3 top-3 rounded-full border border-white/80 bg-white/85 px-2.5 py-1 text-[11px] font-bold text-[#0f291e] shadow-sm backdrop-blur-md">
          {badgeText}
        </span>
      )}
    </div>
  );
}

export default function MarketplacePage() {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [activeTab, setActiveTab] = useState<"direct" | "live-market">("direct");

  // Direct listings state
  const [listings, setListings] = useState<Listing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Live BD Market state (REST + SSE)
  const [marketPrices, setMarketPrices] = useState<LivePriceItem[]>([]);
  const [loadingMarket, setLoadingMarket] = useState(true);
  const [syncingMarket, setSyncingMarket] = useState(false);
  const [marketSource, setMarketSource] = useState("Connecting...");
  const [marketSyncedAt, setMarketSyncedAt] = useState("");
  const [isMarketLive, setIsMarketLive] = useState(false);
  const [marketSearch, setMarketSearch] = useState("");
  const [marketCategory, setMarketCategory] = useState("All");

  // Drawers & UI state
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [isCreateListingOpen, setIsCreateListingOpen] = useState(false);
  const [language, setLanguage] = useState<Language>("en");

  // Create Listing form fields (controlled so Live Market tab can pre-fill them)
  const [draftCrop, setDraftCrop] = useState("");
  const [draftQuantity, setDraftQuantity] = useState("");
  const [draftAskingPrice, setDraftAskingPrice] = useState("");
  const [draftHarvestDate, setDraftHarvestDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [draftGrade, setDraftGrade] = useState("Grade A");

  const [currentLocation, setCurrentLocation] = useState("Dhaka, Bangladesh");
  const [detectingLocation, setDetectingLocation] = useState(false);

  const [bidAmount, setBidAmount] = useState("");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const isFarmer = user?.role === "farmer";
  const isBidder = user?.role === "bidder";

  // Hydrate shared language preference across pages
  useEffect(() => {
    const savedLang = localStorage.getItem("daichi_lang");
    if (savedLang === "en" || savedLang === "bn") {
      setLanguage(savedLang);
    }
  }, []);

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    localStorage.setItem("daichi_lang", nextLang);
  };

  const copy =
    language === "en"
      ? {
          title: "Produce Marketplace",
          subtitle: isBidder
            ? "Source verified harvests directly from farm gates with live Bangladesh market benchmarks."
            : "Your harvest, offered directly to buyers—backed by live Bangladesh market rates.",
          langLabel: "Switch language",
          tabDirect: "Direct Listings & Bids",
          tabLive: "Live BD Market",
          create: "Create New Listing",
          syncPrices: "Sync Live Prices",
          syncingPrices: "Syncing...",
          currentBid: "Current High Bid",
          offers: isBidder ? "Place Bid / Offers" : "Review Offers",
          offersCountLabel: "offers",
          noBids: "No offers yet",
          quantity: "Quantity",
          harvest: "Harvest date",
          locationLabel: "Farm location (Current)",
          detectGps: "Use Current GPS",
          detectingGps: "Detecting...",
          aboveMarket: "Direct farm-gate rate",
          noFee: "0% Middleman fee",
          createTitle: "Create New Listing",
          cropName: "Crop name",
          cropPlaceholder: "e.g. Organic BRRI Dhan-28 Rice",
          quantityKg: "Quantity (kg)",
          askingPrice: "Asking price (৳ per kg)",
          harvestDate: "Harvest date",
          publish: "Publish to PostgreSQL",
          saving: "Saving...",
          receivedOffers: isBidder ? "Live Market Bids" : "Buyer Offers",
          close: "Close drawer",
          closeCreate: "Close create listing form",
          payment: "Payment on delivery",
          accept: "Accept Fair Bid",
          accepted: "Accepted & Synced",
          grade: "Produce grade",
          emptyTitle: "No buyer offers yet",
          emptyCopy:
            "This listing is live on PostgreSQL. Offers will appear here as buyers bid.",
          placeBidLabel: "Your offer (৳ per kg)",
          submitBid: "Submit Offer",
          submittingBid: "Submitting...",
          soldBadge: "Deal Closed",
          yourListing: "Your Listing",
          emptyMarket:
            "No produce listings yet. Farmers can publish the first harvest above.",
          loadingListings: "Loading live PostgreSQL listings...",
          loadingMarket: "Connecting to live Bangladesh market prices...",
          emptyLiveMarket: "No live market prices loaded yet.",
          searchLive: "Search rice, onion, daal, chili...",
          allCategory: "All",
          listThisCrop: "List This Crop",
          viewLiveTab: "View Live Tab",
          liveBdMarket: "Live BD Market",
          officialRate: "Official BD Market Rate",
          liveConnected: "Live Market Connected",
          cachedSnapshot: "Cached Market Snapshot",
          updatedLabel: "Updated:",
          bdRateLabel: "BD Rate",
          useAvg: "Use avg",
          askingLabel: "Asking:",
          sourceLabel: "Source:",
          signals: {
            above: "Above Market",
            below: "Below Market",
            fair: "Fair Market Rate",
          },
        }
      : {
          title: "কৃষিপণ্য বাজার",
          subtitle: isBidder
            ? "সরাসরি কৃষকের ক্ষেত থেকে মানসম্মত ফসল কিনুন — লাইভ বাজারদরের সাথে।"
            : "আপনার ফসল, সরাসরি ক্রেতার কাছে — সরকারি বাজারদর যাচাই করে।",
          langLabel: "ভাষা পরিবর্তন করুন",
          tabDirect: "সরাসরি বাজার ও দরদাম",
          tabLive: "লাইভ বাংলাদেশ বাজার",
          create: "নতুন পণ্য যোগ করুন",
          syncPrices: "লাইভ দর আপডেট",
          syncingPrices: "আপডেট হচ্ছে...",
          currentBid: "সর্বোচ্চ দর",
          offers: isBidder ? "দর দিন / দেখুন" : "দর দেখুন",
          offersCountLabel: "টি দর",
          noBids: "এখনও কোনো দর নেই",
          quantity: "পরিমাণ",
          harvest: "ফসল তোলার তারিখ",
          locationLabel: "বর্তমান অবস্থান",
          detectGps: "বর্তমান লোকেশন নিন",
          detectingGps: "শনাক্ত করা হচ্ছে...",
          aboveMarket: "সরাসরি খামার দর",
          noFee: "০% মধ্যস্বত্বভোগীর ফি",
          createTitle: "নতুন পণ্য যোগ করুন",
          cropName: "ফসলের নাম",
          cropPlaceholder: "যেমন: অর্গানিক ব্রি ধান-২৮ চাল",
          quantityKg: "পরিমাণ (কেজি)",
          askingPrice: "দাম (৳ প্রতি কেজি)",
          harvestDate: "ফসল তোলার তারিখ",
          publish: "পণ্য তালিকাভুক্ত করুন",
          saving: "সংরক্ষণ হচ্ছে...",
          receivedOffers: isBidder ? "চলমান ক্রেতার দর" : "ক্রেতার দর",
          close: "বন্ধ করুন",
          closeCreate: "ফর্ম বন্ধ করুন",
          payment: "পণ্য পৌঁছালে মূল্য পরিশোধ",
          accept: "ন্যায্য দর গ্রহণ করুন",
          accepted: "দর গৃহীত হয়েছে",
          grade: "পণ্যের মান",
          emptyTitle: "এখনও কোনো ক্রেতার দর নেই",
          emptyCopy:
            "আপনার পণ্য তালিকাভুক্ত হয়েছে। ক্রেতারা দর দিলে এখানে দেখতে পাবেন।",
          placeBidLabel: "আপনার দর (৳ প্রতি কেজি)",
          submitBid: "দর জমা দিন",
          submittingBid: "জমা হচ্ছে...",
          soldBadge: "বিক্রিত",
          yourListing: "আপনার পণ্য",
          emptyMarket:
            "এখনও কোনো পণ্য নেই। কৃষকরা উপরে নতুন পণ্য যোগ করতে পারবেন।",
          loadingListings: "সরাসরি বাজারের তালিকা লোড হচ্ছে...",
          loadingMarket: "লাইভ বাংলাদেশের বাজারদরের সাথে সংযোগ হচ্ছে...",
          emptyLiveMarket: "এখনও কোনো লাইভ বাজারদর লোড হয়নি।",
          searchLive: "চাল, পেঁয়াজ, ডাল, মরিচ খুঁজুন...",
          allCategory: "সব",
          listThisCrop: "এই ফসল বিক্রি করুন",
          viewLiveTab: "লাইভ বাজার দেখুন",
          liveBdMarket: "লাইভ বাজারদর",
          officialRate: "সরকারি বাজারদর",
          liveConnected: "লাইভ বাজার সংযুক্ত",
          cachedSnapshot: "সংরক্ষিত বাজারদর",
          updatedLabel: "আপডেট:",
          bdRateLabel: "বাজারদর",
          useAvg: "গড় দর বসান",
          askingLabel: "চাহিদা দর:",
          sourceLabel: "সূত্র:",
          signals: {
            above: "বাজারের উপরে",
            below: "বাজারের নিচে",
            fair: "ন্যায্য বাজারদর",
          },
        };

  const detectCurrentLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) return;
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );
          const geo = await res.json();
          const area =
            geo?.address?.suburb ||
            geo?.address?.city_district ||
            geo?.address?.city ||
            geo?.address?.town ||
            geo?.address?.district ||
            "Dhaka";
          const country = geo?.address?.country || "Bangladesh";
          setCurrentLocation(`${area}, ${country}`);
        } catch {
          setCurrentLocation("Dhaka, Bangladesh");
        } finally {
          setDetectingLocation(false);
        }
      },
      () => {
        setCurrentLocation("Dhaka, Bangladesh");
        setDetectingLocation(false);
      },
      { timeout: 8000 }
    );
  }, []);

  const fetchListings = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/marketplace/listings`);
      if (!res.ok) throw new Error("Failed to load listings");
      const data: Listing[] = await res.json();
      setListings(data);

      setSelectedListing((prev) =>
        prev ? data.find((item) => Number(item.id) === Number(prev.id)) || null : null
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingListings(false);
    }
  }, []);

  const fetchLiveMarket = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/live-market/prices`);
      if (!res.ok) throw new Error("Live market endpoint unavailable");
      const data = await res.json();
      setMarketPrices(data.items || []);
      setMarketSource(data.source_used || "PostgreSQL Cache");
      setMarketSyncedAt(data.synced_at || "");
      setIsMarketLive(Boolean(data.live));
    } catch (err) {
      console.error(err);
      setMarketSource("Offline — start backend live_market router");
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  useEffect(() => {
    const rawUser = localStorage.getItem("daichi_user");
    if (rawUser) {
      try {
        setUser(JSON.parse(rawUser));
      } catch {
        setUser(null);
      }
    }
    detectCurrentLocation();
    fetchListings();
    fetchLiveMarket();

    // Real-time Server-Sent Events subscription for Live BD Market
    const eventSource = new EventSource(`${API_BASE}/api/live-market/stream`);
    eventSource.addEventListener("prices", (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data);
        if (Array.isArray(parsed.items)) {
          setMarketPrices(parsed.items);
          setMarketSource(parsed.source_used || "Live Stream");
          setMarketSyncedAt(parsed.synced_at || "");
          setIsMarketLive(Boolean(parsed.live));
          setLoadingMarket(false);
        }
      } catch {
        // Ignore malformed heartbeat frames
      }
    });

    return () => eventSource.close();
  }, [detectCurrentLocation, fetchListings, fetchLiveMarket]);

  const findBenchmark = useCallback(
    (cropName: string): LivePriceItem | null => {
      const q = cropName.trim().toLowerCase();
      if (q.length < 2 || marketPrices.length === 0) return null;

      const directMatch = marketPrices.find(
        (m) =>
          m.commodity_name.toLowerCase().includes(q) ||
          q.includes(m.commodity_name.toLowerCase()) ||
          (m.commodity_name_bn && m.commodity_name_bn.includes(cropName.trim()))
      );
      if (directMatch) return directMatch;

      const key = inferCropKey(q);
      if (key !== "harvest") {
        return marketPrices.find((m) => m.image_key === key) || null;
      }
      return null;
    },
    [marketPrices]
  );

  const draftBenchmark = useMemo(
    () => findBenchmark(draftCrop),
    [draftCrop, findBenchmark]
  );

  const marketCategories = useMemo(() => {
    const unique = Array.from(new Set(marketPrices.map((item) => item.category)));
    return ["All", ...unique];
  }, [marketPrices]);

  const filteredMarketPrices = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    return marketPrices.filter((item) => {
      const matchCat = marketCategory === "All" || item.category === marketCategory;
      const matchQuery =
        !q ||
        item.commodity_name.toLowerCase().includes(q) ||
        (item.commodity_name_bn || "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [marketPrices, marketCategory, marketSearch]);

  async function handleSyncLiveMarket() {
    setBannerError(null);
    setBannerSuccess(null);
    setSyncingMarket(true);

    try {
      const res = await fetch(`${API_BASE}/api/live-market/sync`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not sync live market prices.");

      setMarketPrices(data.items || []);
      setMarketSource(data.source_used || "DAM Live");
      setMarketSyncedAt(data.synced_at || "");
      setIsMarketLive(Boolean(data.live));
      setBannerSuccess(
        language === "bn"
          ? `${data.source_used} থেকে ${data.total}টি পণ্যের দর আপডেট হয়েছে।`
          : `Synced ${data.total} commodities via ${data.source_used}.`
      );
    } catch (err: unknown) {
      setBannerError(
        err instanceof Error ? err.message : "Failed to sync live market prices."
      );
    } finally {
      setSyncingMarket(false);
    }
  }

  function openCreateFromLiveItem(item: LivePriceItem) {
    setSelectedListing(null);
    setBannerError(null);
    setDraftCrop(item.commodity_name);
    setDraftAskingPrice(String(item.midpoint_bdt));
    setIsCreateListingOpen(true);
  }

  async function handleCreateListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(`${API_BASE}/api/marketplace/listings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          crop_name: draftCrop.trim(),
          quantity_kg: Number(draftQuantity),
          asking_price_per_kg: Number(draftAskingPrice),
          harvest_date: draftHarvestDate,
          grade: draftGrade,
          location: currentLocation.trim() || "Dhaka, Bangladesh",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not create listing.");

      setListings((prev) => [data, ...prev]);
      setIsCreateListingOpen(false);
      setActiveTab("direct");
      setDraftCrop("");
      setDraftQuantity("");
      setDraftAskingPrice("");
      setBannerSuccess(
        language === "bn"
          ? `"${data.crop_name}" (${data.region}) মার্কেটপ্লেসে প্রকাশিত হয়েছে।`
          : `Published "${data.crop_name}" (${data.region}) to PostgreSQL marketplace.`
      );
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to publish listing.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePlaceBid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedListing) return;

    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(
        `${API_BASE}/api/marketplace/listings/${selectedListing.id}/bids`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            offered_price_per_kg: Number(bidAmount),
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not submit bid.");

      setBidAmount("");
      setBannerSuccess(
        language === "bn"
          ? `${selectedListing.crop_name}-এর জন্য ৳${data.offered_price_per_kg}/কেজি দর জমা হয়েছে।`
          : `Offer of ৳${data.offered_price_per_kg}/kg placed on ${selectedListing.crop_name}.`
      );
      await fetchListings();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to submit offer.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptBid(bidId: number) {
    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(`${API_BASE}/api/marketplace/bids/${bidId}/accept`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not accept bid.");

      setBannerSuccess(
        language === "bn"
          ? `দর গৃহীত হয়েছে! ৳${data.payout_bdt.toLocaleString()} আপনার হিসাব খাতায় যুক্ত হয়েছে।`
          : `Bid accepted! ৳${data.payout_bdt.toLocaleString()} auto-synced to your Finance Ledger.`
      );
      await fetchListings();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to accept bid.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedBenchmark = selectedListing
    ? findBenchmark(selectedListing.crop_name)
    : null;

  const getCommodityDisplayName = (item: LivePriceItem) =>
    language === "bn" && item.commodity_name_bn
      ? item.commodity_name_bn
      : item.commodity_name;

  return (
    <MotionConfig reducedMotion="user">
      <div lang={language} className="space-y-7 text-[#0f291e]">
        {/* Header Bar */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="mb-2 text-3xl font-black tracking-tight text-[#0f291e] md:text-[2.4rem]">
              {copy.title}
            </h2>
            <p className="text-sm text-[#40564a] md:text-base">{copy.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
            {/* Shared English / Bangla Switcher */}
            <div
              role="group"
              aria-label={copy.langLabel}
              className="inline-flex items-center gap-1 p-1 rounded-warm bg-white/80 border border-daichi-charcoal/15 shadow-xs"
            >
              <Languages className="w-3.5 h-3.5 text-daichi-forest ml-1.5 mr-0.5 shrink-0" />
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
                    className={`relative px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? "text-white"
                        : "text-daichi-muted hover:text-daichi-charcoal"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="marketplaceLangToggle"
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

            {activeTab === "live-market" && (
              <motion.button
                type="button"
                onClick={handleSyncLiveMarket}
                disabled={syncingMarket}
                whileTap={{ scale: 0.97 }}
                className="inline-flex items-center justify-center gap-2 rounded-[1.15rem] border border-[#cbded0] bg-white/85 px-4 py-3 text-sm font-semibold text-[#0f4935] shadow-sm transition hover:bg-white disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncingMarket ? "animate-spin" : ""}`}
                />
                {syncingMarket ? copy.syncingPrices : copy.syncPrices}
              </motion.button>
            )}

            {isFarmer && (
              <motion.button
                type="button"
                onClick={() => {
                  setSelectedListing(null);
                  setBannerError(null);
                  setIsCreateListingOpen(true);
                }}
                whileTap={{ scale: 0.97 }}
                className="inline-flex items-center justify-center rounded-[1.15rem] bg-[#0f4935] px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_30px_rgba(15,73,53,0.2)] transition-colors hover:bg-[#0b3d2c] cursor-pointer"
              >
                + {copy.create}
              </motion.button>
            )}
          </div>
        </div>

        {/* Marketplace Internal Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Marketplace sections"
            className="relative inline-flex rounded-[1.25rem] border border-white/90 bg-white/60 p-1.5 shadow-sm backdrop-blur-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "direct"}
              onClick={() => setActiveTab("direct")}
              className={`relative z-10 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                activeTab === "direct"
                  ? "text-white"
                  : "text-[#40564a] hover:text-[#0f291e]"
              }`}
            >
              {activeTab === "direct" && (
                <motion.span
                  layoutId="marketplace-tab-pill"
                  className="absolute inset-0 -z-10 rounded-xl bg-[#0f4935] shadow-sm"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <Store className="h-4 w-4" />
              {copy.tabDirect}
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  activeTab === "direct"
                    ? "bg-white/20 text-white"
                    : "bg-[#0f4935]/10 text-[#0f4935]"
                }`}
              >
                {listings.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "live-market"}
              onClick={() => setActiveTab("live-market")}
              className={`relative z-10 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                activeTab === "live-market"
                  ? "text-white"
                  : "text-[#40564a] hover:text-[#0f291e]"
              }`}
            >
              {activeTab === "live-market" && (
                <motion.span
                  layoutId="marketplace-tab-pill"
                  className="absolute inset-0 -z-10 rounded-xl bg-[#0f4935] shadow-sm"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <Globe className="h-4 w-4" />
              {copy.tabLive}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${
                  activeTab === "live-market"
                    ? "bg-emerald-300/25 text-emerald-100"
                    : "bg-emerald-600/15 text-[#0f4935]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isMarketLive ? "animate-pulse bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {marketPrices.length}
              </span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c6e4d1] bg-[#e5f5e9]/85 px-3.5 py-1.5 text-xs font-semibold text-[#17452e]">
            <ShieldCheck className="h-3.5 w-3.5" />
            {copy.noFee}
          </span>
        </div>

        {/* Status Feedback Banners */}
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

        {/* TAB 1: DIRECT LISTINGS & BIDS */}
        {activeTab === "direct" ? (
          loadingListings ? (
            <div className="flex items-center justify-center py-16 text-sm font-medium text-[#40564a] gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#0f4935]" />
              <span>{copy.loadingListings}</span>
            </div>
          ) : listings.length === 0 ? (
            <GlassCard className="border-white/80 bg-white/60 p-10 text-center">
              <p className="text-sm font-semibold text-[#40564a]">{copy.emptyMarket}</p>
            </GlassCard>
          ) : (
            <motion.div
              className="grid grid-cols-1 gap-6 md:grid-cols-2"
              initial="hidden"
              animate="visible"
              variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
            >
              {listings.map((item, index) => {
                const isOwnListing =
                  user != null && Number(user.id) === Number(item.farmer_id);
                const isSold = item.status.toLowerCase() === "sold";
                const benchmark = findBenchmark(item.crop_name);
                const signalKey = getPriceSignal(item.asking_price_per_kg, benchmark);

                return (
                  <motion.div
                    key={item.id}
                    variants={listingVariants}
                    whileHover={{ y: -4 }}
                    className={index === 0 ? "group md:col-span-2" : "group"}
                  >
                    <GlassCard className="h-full border-white/80 bg-white/60 backdrop-blur-xl transition-[border-color,box-shadow] group-hover:border-[#9ecab0] group-hover:shadow-[0_18px_44px_rgba(15,41,30,0.13),inset_0_1px_0_rgba(255,255,255,0.95)]">
                      <div className="relative">
                        <div
                          className={`mb-5 flex flex-col gap-5 ${
                            index === 0
                              ? "md:flex-row md:items-start md:justify-between"
                              : "sm:flex-row sm:items-start sm:justify-between"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center rounded-full border border-[#d9e7dc] bg-[#e8f2e9] px-3 py-1 text-xs font-semibold text-[#214d38]">
                                {copy.grade}: {item.grade.replace("Grade ", "")}
                              </span>
                              {isOwnListing && (
                                <span className="inline-flex items-center rounded-full bg-[#0f4935] px-2.5 py-1 text-[11px] font-semibold text-white">
                                  {copy.yourListing}
                                </span>
                              )}
                              {isSold && (
                                <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                                  {copy.soldBadge}
                                </span>
                              )}
                              {signalKey && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                    signalKey === "above"
                                      ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                                      : signalKey === "below"
                                      ? "border-rose-200 bg-rose-100 text-rose-800"
                                      : "border-amber-200 bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  <TrendingUp className="h-3 w-3" />
                                  {copy.signals[signalKey]}
                                </span>
                              )}
                            </div>
                            <h3 className="max-w-[30rem] text-xl font-extrabold leading-tight text-[#0f291e] md:text-2xl">
                              {item.crop_name}
                            </h3>
                          </div>
                          <span className="text-xl font-bold tracking-tight text-[#214d38] md:text-2xl">
                            ৳{item.asking_price_per_kg} / kg
                          </span>
                        </div>

                        {benchmark && (
                          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c6e4d1] bg-[#e5f5e9]/65 px-3.5 py-2 text-xs">
                            <span className="font-semibold text-[#17452e]">
                              {copy.liveBdMarket} ({getCommodityDisplayName(benchmark)}): ৳
                              {benchmark.min_price_bdt}–৳{benchmark.max_price_bdt}/
                              {benchmark.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab("live-market")}
                              className="font-bold text-[#0f4935] underline cursor-pointer"
                            >
                              {copy.viewLiveTab}
                            </button>
                          </div>
                        )}

                        <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#40564a]">
                          <div className="flex items-center gap-2">
                            <Tag className="h-4 w-4 text-daichi-sage" />
                            <span>
                              {copy.quantity}:{" "}
                              <strong className="font-semibold text-[#0f291e]">
                                {item.quantity_kg} kg
                              </strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-daichi-sage" />
                            <span>
                              {copy.harvest}:{" "}
                              {formatHarvestDate(item.harvest_date, language)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-daichi-sage" />
                            <span>
                              {item.farmer_name} ({item.region})
                            </span>
                          </div>
                        </div>

                        <div
                          className={`flex flex-col gap-5 border-t border-[#dce8df] pt-4 ${
                            index === 0
                              ? "md:flex-row md:items-end md:justify-between"
                              : "sm:flex-row sm:items-end sm:justify-between"
                          }`}
                        >
                          <div className={index === 0 ? "md:flex-1" : ""}>
                            <p className="text-xs font-semibold text-[#40564a]">
                              {copy.currentBid}
                            </p>
                            <p
                              className={`mt-1 font-black leading-none tracking-tight text-[#0f291e] ${
                                index === 0 ? "text-4xl md:text-5xl" : "text-2xl"
                              }`}
                            >
                              {item.top_bid ? `৳${item.top_bid} / kg` : copy.noBids}{" "}
                              {item.bids_count > 0 && (
                                <span className="text-sm font-medium text-[#52675b]">
                                  ({item.bids_count} {copy.offersCountLabel})
                                </span>
                              )}
                            </p>
                            {index === 0 && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f1dd9f] bg-[#fff8df] px-3 py-1.5 text-xs font-semibold text-[#573e08]">
                                  <TrendingUp className="h-3.5 w-3.5" />
                                  {copy.aboveMarket}
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c6e4d1] bg-[#e5f5e9] px-3 py-1.5 text-xs font-semibold text-[#17452e]">
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  {copy.noFee}
                                </span>
                              </div>
                            )}
                          </div>

                          <motion.button
                            onClick={() => {
                              setIsCreateListingOpen(false);
                              setBannerError(null);
                              setBidAmount(
                                String(
                                  item.top_bid
                                    ? item.top_bid + 1
                                    : item.asking_price_per_kg
                                )
                              );
                              setSelectedListing(item);
                            }}
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            className="inline-flex items-center justify-center gap-1.5 self-start rounded-full border border-[#cbded0] bg-white/80 px-4 py-2.5 text-sm font-bold text-[#17452e] transition hover:border-[#8db49a] hover:bg-white cursor-pointer"
                          >
                            {isBidder && !isSold ? (
                              <Gavel className="h-4 w-4 text-[#0f4935]" />
                            ) : null}
                            {copy.offers} <ArrowUpRight className="h-4 w-4" />
                          </motion.button>
                        </div>
                      </div>
                    </GlassCard>
                  </motion.div>
                );
              })}
            </motion.div>
          )
        ) : (
          /* TAB 2: LIVE BD MARKET BOARD */
          <div className="space-y-5">
            <GlassCard className="space-y-4 border-white/80 bg-white/60 backdrop-blur-xl">
              {/* Live Feed Connection Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c6e4d1] bg-[#e5f5e9]/70 px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#0f291e]">
                  <Radio
                    className={`h-4 w-4 ${
                      isMarketLive ? "animate-pulse text-emerald-600" : "text-amber-600"
                    }`}
                  />
                  <span>
                    {isMarketLive ? copy.liveConnected : copy.cachedSnapshot}
                  </span>
                  <span className="font-normal text-[#40564a]">• {marketSource}</span>
                </div>
                <span className="text-[11px] font-medium text-[#40564a]">
                  {copy.updatedLabel} {formatSyncTime(marketSyncedAt, language)}
                </span>
              </div>

              {/* Search & Category Filter */}
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#40564a]" />
                  <input
                    type="text"
                    value={marketSearch}
                    onChange={(e) => setMarketSearch(e.target.value)}
                    placeholder={copy.searchLive}
                    className="w-full rounded-xl border border-white/90 bg-white/85 py-2.5 pl-10 pr-4 text-sm text-[#0f291e] outline-none focus:border-[#0f4935]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {marketCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMarketCategory(cat)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        marketCategory === cat
                          ? "bg-[#0f4935] text-white"
                          : "bg-white/75 text-[#40564a] hover:bg-white"
                      }`}
                    >
                      {cat === "All" ? copy.allCategory : cat}
                    </button>
                  ))}
                </div>
              </div>
            </GlassCard>

            {loadingMarket ? (
              <div className="flex items-center justify-center py-16 text-sm font-medium text-[#40564a] gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-[#0f4935]" />
                <span>{copy.loadingMarket}</span>
              </div>
            ) : filteredMarketPrices.length === 0 ? (
              <GlassCard className="border-white/80 bg-white/60 p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-[#40564a]">
                  {copy.emptyLiveMarket}
                </p>
                <button
                  type="button"
                  onClick={handleSyncLiveMarket}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0f4935] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {copy.syncPrices}
                </button>
              </GlassCard>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMarketPrices.map((item) => (
                  <motion.div
                    key={item.id}
                    variants={listingVariants}
                    initial="hidden"
                    animate="visible"
                    className="group"
                  >
                    <GlassCard className="flex h-full flex-col justify-between gap-4 border-white/80 bg-white/65 backdrop-blur-xl">
                      <div className="space-y-3">
                        <CropPhotoBanner
                          imageKey={item.image_key}
                          title={getCommodityDisplayName(item)}
                          badgeText={item.category}
                          language={language}
                        />

                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-extrabold text-[#0f291e]">
                            {getCommodityDisplayName(item)}
                          </h3>

                          {item.change_pct !== 0 && (
                            <span
                              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                                item.change_pct > 0
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {item.change_pct > 0 ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {item.change_pct > 0 ? "+" : ""}
                              {item.change_pct}%
                            </span>
                          )}
                        </div>

                        <div className="rounded-xl bg-white/80 p-3 border border-[#dce8df]">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#40564a]">
                            {copy.officialRate}
                          </p>
                          <p className="mt-0.5 text-xl font-black text-[#0f291e]">
                            ৳{item.min_price_bdt} – ৳{item.max_price_bdt}
                            <span className="text-xs font-semibold text-[#40564a]">
                              {" "}
                              / {item.unit}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5 border-t border-[#dce8df] pt-3">
                        <div className="flex items-center justify-between text-[11px] text-[#40564a]">
                          <span className="truncate font-semibold text-[#0f4935]">
                            {item.source}
                          </span>
                          <span className="shrink-0">
                            {formatSyncTime(item.updated_at, language)}
                          </span>
                        </div>

                        {isFarmer && (
                          <button
                            type="button"
                            onClick={() => openCreateFromLiveItem(item)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0f4935] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0b3d2c] cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {copy.listThisCrop}
                          </button>
                        )}
                      </div>
                    </GlassCard>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Farmer Create Listing Drawer */}
        {isCreateListingOpen && isFarmer && (
          <div
            className="fixed inset-0 bg-black/20 backdrop-blur-sm flex justify-end z-50"
            onClick={() => setIsCreateListingOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-listing-title"
              className="w-full max-w-md glass-panel h-full p-6 space-y-6 overflow-y-auto border-l border-white/80 shadow-2xl bg-white/90"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-white/60 pb-4">
                <h3
                  id="create-listing-title"
                  className="font-bold text-lg text-daichi-charcoal"
                >
                  {copy.createTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCreateListingOpen(false)}
                  aria-label={copy.closeCreate}
                  className="text-daichi-muted hover:text-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateListing} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                    {copy.cropName}
                    <input
                      name="crop"
                      required
                      maxLength={100}
                      value={draftCrop}
                      onChange={(e) => setDraftCrop(e.target.value)}
                      className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                      placeholder={copy.cropPlaceholder}
                    />
                  </label>
                  {draftBenchmark && (
                    <div className="flex items-center justify-between rounded-xl border border-[#c6e4d1] bg-[#e5f5e9] px-3 py-2 text-xs text-[#17452e]">
                      <span>
                        {copy.bdRateLabel} ({getCommodityDisplayName(draftBenchmark)}):{" "}
                        <strong>
                          ৳{draftBenchmark.min_price_bdt}–৳{draftBenchmark.max_price_bdt}/
                          {draftBenchmark.unit}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAskingPrice(String(draftBenchmark.midpoint_bdt))
                        }
                        className="font-bold underline cursor-pointer"
                      >
                        {copy.useAvg}
                      </button>
                    </div>
                  )}
                </div>

                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.quantityKg}
                  <input
                    name="quantity"
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={draftQuantity}
                    onChange={(e) => setDraftQuantity(e.target.value)}
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                    placeholder="500"
                  />
                </label>

                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.askingPrice}
                  <input
                    name="askingPrice"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={draftAskingPrice}
                    onChange={(e) => setDraftAskingPrice(e.target.value)}
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                    placeholder="48"
                  />
                </label>

                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.harvestDate}
                  <input
                    name="harvestDate"
                    type="date"
                    required
                    value={draftHarvestDate}
                    onChange={(e) => setDraftHarvestDate(e.target.value)}
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                  />
                </label>

                <div className="space-y-1 text-sm font-medium text-daichi-charcoal">
                  <div className="flex items-center justify-between">
                    <span>{copy.locationLabel}</span>
                    <button
                      type="button"
                      onClick={detectCurrentLocation}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f4935] hover:underline cursor-pointer"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      {detectingLocation ? copy.detectingGps : copy.detectGps}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={currentLocation}
                    onChange={(e) => setCurrentLocation(e.target.value)}
                    required
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.grade}
                  <select
                    name="grade"
                    value={draftGrade}
                    onChange={(e) => setDraftGrade(e.target.value)}
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Grade A+">Grade A+</option>
                    <option value="Grade A">Grade A</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Grade C">Grade C</option>
                  </select>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-daichi-forest text-white py-2.5 rounded-warm font-semibold text-sm hover:bg-daichi-forest/90 transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? copy.saving : copy.publish}
                </button>
              </form>
            </section>
          </div>
        )}

        {/* Role-Aware Offers & Bidding Drawer */}
        <AnimatePresence>
          {selectedListing && (
            <motion.div
              className="fixed inset-0 z-50 flex justify-end bg-[#0f291e]/25 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedListing(null)}
            >
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="offers-title"
                className="glass-panel h-full w-full max-w-md overflow-y-auto border-l border-white/80 bg-white/90 p-6 shadow-2xl backdrop-blur-xl sm:p-8 space-y-6"
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 30, stiffness: 280 }}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 border-b border-[#dce8df] pb-5">
                  <div>
                    <p className="text-sm font-semibold text-[#52675b]">
                      {copy.receivedOffers}
                    </p>
                    <h3
                      id="offers-title"
                      className="mt-1 text-xl font-bold leading-tight text-[#0f291e]"
                    >
                      {selectedListing.crop_name}
                    </h3>
                    <p className="text-xs text-[#52675b] mt-1">
                      {copy.askingLabel} ৳{selectedListing.asking_price_per_kg}/kg •{" "}
                      {selectedListing.quantity_kg} kg
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedListing(null)}
                    aria-label={copy.close}
                    className="rounded-full p-2 text-[#40564a] transition hover:bg-white/80 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {selectedBenchmark && (
                  <div className="rounded-2xl border border-[#c6e4d1] bg-[#e5f5e9]/75 p-3.5 text-xs text-[#17452e]">
                    <p className="font-bold">
                      {copy.liveBdMarket} ({getCommodityDisplayName(selectedBenchmark)}): ৳
                      {selectedBenchmark.min_price_bdt}–৳{selectedBenchmark.max_price_bdt}
                      /{selectedBenchmark.unit}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#40564a]">
                      {copy.sourceLabel} {selectedBenchmark.source}
                    </p>
                  </div>
                )}

                {/* Bidder Action: Place a New Offer */}
                {isBidder && selectedListing.status.toLowerCase() === "open" && (
                  <form
                    onSubmit={handlePlaceBid}
                    className="rounded-[1.4rem] border border-[#c6e4d1] bg-[#e5f5e9]/60 p-5 space-y-3"
                  >
                    <label className="block text-xs font-bold text-[#0f291e]">
                      {copy.placeBidLabel}
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        required
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#9ecab0] bg-white px-3.5 py-2.5 text-sm font-bold text-[#0f291e]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-xl bg-[#0f4935] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#0b3d2c] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? copy.submittingBid : copy.submitBid}
                    </button>
                  </form>
                )}

                {/* List of All PostgreSQL Bids */}
                {selectedListing.bids.length > 0 ? (
                  <div className="space-y-3">
                    {selectedListing.bids.map((bid) => {
                      const isOwner =
                        user != null &&
                        Number(user.id) === Number(selectedListing.farmer_id);
                      const canAccept =
                        isFarmer &&
                        isOwner &&
                        selectedListing.status.toLowerCase() === "open" &&
                        bid.status.toLowerCase() === "pending";

                      return (
                        <div
                          key={bid.id}
                          className="rounded-[1.4rem] border border-white/90 bg-white/80 p-5 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#0f291e]">
                                {bid.bidder_name}
                              </p>
                              <p className="mt-1 text-xs text-[#52675b]">
                                {copy.payment}
                              </p>
                            </div>
                            <p className="text-lg font-extrabold text-[#0f4935]">
                              ৳{bid.offered_price_per_kg} / kg
                            </p>
                          </div>

                          {canAccept && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={submitting}
                              onClick={() => handleAcceptBid(bid.id)}
                              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f4935] px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:bg-[#0b3d2c] disabled:opacity-50 cursor-pointer"
                            >
                              {copy.accept}
                            </motion.button>
                          )}

                          {bid.status.toLowerCase() === "accepted" && (
                            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-[#0f4935]">
                              <Check className="h-3.5 w-3.5" /> {copy.accepted}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[1.4rem] border border-[#dce8df] bg-white/65 p-5">
                    <h4 className="font-semibold text-[#0f291e]">{copy.emptyTitle}</h4>
                    <p className="mt-2 text-sm leading-relaxed text-[#40564a]">
                      {copy.emptyCopy}
                    </p>
                  </div>
                )}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}