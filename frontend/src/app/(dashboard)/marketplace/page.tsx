"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion, type Variants } from "framer-motion";
import GlassCard from "../../components/ui/GlassCard";
import {
  Tag,
  Calendar,
  ArrowUpRight,
  Check,
  ShieldCheck,
  TrendingUp,
  X,
  MapPin,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Gavel,
  LocateFixed,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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

type StoredUser = {
  id: number | string;
  full_name: string;
  email: string;
  role: "farmer" | "bidder";
  region_or_org?: string;
};

const listingVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

function formatHarvestDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export default function MarketplacePage() {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [isCreateListingOpen, setIsCreateListingOpen] = useState(false);
  const [language, setLanguage] = useState<"en" | "bn">("en");

  const [currentLocation, setCurrentLocation] = useState("Dhaka, Bangladesh");
  const [detectingLocation, setDetectingLocation] = useState(false);

  const [bidAmount, setBidAmount] = useState("");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const isFarmer = user?.role === "farmer";
  const isBidder = user?.role === "bidder";

  const copy =
    language === "en"
      ? {
          title: "Produce Marketplace",
          subtitle: isBidder
            ? "Source verified harvests directly from farm gates."
            : "Your harvest, offered directly to buyers.",
          create: "Create New Listing",
          currentBid: "Current High Bid",
          offers: isBidder ? "Place Bid / Offers" : "Review Offers",
          noBids: "No offers yet",
          quantity: "Quantity",
          harvest: "Harvest date",
          locationLabel: "Farm location (Current)",
          detectGps: "Use Current GPS",
          aboveMarket: "Direct farm-gate rate",
          noFee: "0% Middleman fee",
          createTitle: "Create New Listing",
          cropName: "Crop name",
          quantityKg: "Quantity (kg)",
          askingPrice: "Asking price (৳ per kg)",
          harvestDate: "Harvest date",
          publish: "Publish to PostgreSQL",
          receivedOffers: isBidder ? "Live Market Bids" : "Buyer Offers",
          close: "Close drawer",
          payment: "Payment on delivery",
          accept: "Accept Fair Bid",
          accepted: "Accepted & Synced",
          grade: "Produce grade",
          emptyTitle: "No buyer offers yet",
          emptyCopy:
            "This listing is live on PostgreSQL. Offers will appear here as buyers bid.",
          placeBidLabel: "Your offer (৳ per kg)",
          submitBid: "Submit Offer",
          soldBadge: "Deal Closed",
          yourListing: "Your Listing",
          emptyMarket: "No produce listings yet. Farmers can publish the first harvest above.",
        }
      : {
          title: "কৃষিপণ্য বাজার",
          subtitle: isBidder
            ? "সরাসরি কৃষকের ক্ষেত থেকে মানসম্মত ফসল কিনুন।"
            : "আপনার ফসল, সরাসরি ক্রেতার কাছে।",
          create: "নতুন পণ্য যোগ করুন",
          currentBid: "সর্বোচ্চ দর",
          offers: isBidder ? "দর দিন / দেখুন" : "দর দেখুন",
          noBids: "এখনও কোনো দর নেই",
          quantity: "পরিমাণ",
          harvest: "ফসল তোলার তারিখ",
          locationLabel: "বর্তমান অবস্থান",
          detectGps: "বর্তমান লোকেশন নিন",
          aboveMarket: "সরাসরি খামার দর",
          noFee: "০% মধ্যস্বত্বভোগীর ফি",
          createTitle: "নতুন পণ্য যোগ করুন",
          cropName: "ফসলের নাম",
          quantityKg: "পরিমাণ (কেজি)",
          askingPrice: "দাম (৳ প্রতি কেজি)",
          harvestDate: "ফসল তোলার তারিখ",
          publish: "পণ্য তালিকাভুক্ত করুন",
          receivedOffers: isBidder ? "চলমান ক্রেতার দর" : "ক্রেতার দর",
          close: "বন্ধ করুন",
          payment: "পণ্য পৌঁছালে মূল্য পরিশোধ",
          accept: "ন্যায্য দর গ্রহণ করুন",
          accepted: "দর গৃহীত হয়েছে",
          grade: "পণ্যের মান",
          emptyTitle: "এখনও কোনো ক্রেতার দর নেই",
          emptyCopy: "আপনার পণ্য তালিকাভুক্ত হয়েছে। ক্রেতারা দর দিলে এখানে দেখতে পাবেন।",
          placeBidLabel: "আপনার দর (৳ প্রতি কেজি)",
          submitBid: "দর জমা দিন",
          soldBadge: "বিক্রিত",
          yourListing: "আপনার পণ্য",
          emptyMarket: "এখনও কোনো পণ্য নেই। কৃষকরা উপরে নতুন পণ্য যোগ করতে পারবেন।",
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
      setLoading(false);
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
  }, [detectCurrentLocation, fetchListings]);

  async function handleCreateListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const token = localStorage.getItem("daichi_token");

    try {
      const res = await fetch(`${API_BASE}/api/marketplace/listings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          crop_name: String(formData.get("crop")).trim(),
          quantity_kg: Number(formData.get("quantity")),
          asking_price_per_kg: Number(formData.get("askingPrice")),
          harvest_date: String(formData.get("harvestDate")),
          grade: String(formData.get("grade")),
          location: currentLocation.trim() || "Dhaka, Bangladesh",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not create listing.");

      setListings((prev) => [data, ...prev]);
      setIsCreateListingOpen(false);
      setBannerSuccess(`Published "${data.crop_name}" (${data.region}) to PostgreSQL marketplace.`);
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
        `Offer of ৳${data.offered_price_per_kg}/kg placed on ${selectedListing.crop_name}.`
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
        `Bid accepted! ৳${data.payout_bdt.toLocaleString()} auto-synced to your Finance Ledger.`
      );
      await fetchListings();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to accept bid.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-7 text-[#0f291e]">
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
                        layoutId="marketplace-language-pill"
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

          {isFarmer && (
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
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
            </div>
          )}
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

        {/* Listings Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm font-medium text-[#40564a] gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-[#0f4935]" />
            <span>Loading live PostgreSQL listings...</span>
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
                          </div>
                          <h3 className="max-w-[30rem] text-xl font-extrabold leading-tight text-[#0f291e] md:text-2xl">
                            {item.crop_name}
                          </h3>
                        </div>
                        <span className="text-xl font-bold tracking-tight text-[#214d38] md:text-2xl">
                          ৳{item.asking_price_per_kg} / kg
                        </span>
                      </div>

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
                            {copy.harvest}: {formatHarvestDate(item.harvest_date)}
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
                                ({item.bids_count} offers)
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
                  aria-label="Close create listing form"
                  className="text-daichi-muted hover:text-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateListing} className="space-y-4">
                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.cropName}
                  <input
                    name="crop"
                    required
                    maxLength={100}
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                    placeholder="e.g. Organic BRRI Dhan-28 Rice"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium text-daichi-charcoal">
                  {copy.quantityKg}
                  <input
                    name="quantity"
                    type="number"
                    required
                    min="1"
                    step="any"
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
                      {detectingLocation ? "Detecting..." : copy.detectGps}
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
                    className="w-full rounded-warm border border-daichi-charcoal/15 bg-white px-3 py-2 text-sm"
                    defaultValue="Grade A"
                  >
                    <option>Grade A+</option>
                    <option>Grade A</option>
                    <option>Grade B</option>
                    <option>Grade C</option>
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-daichi-forest text-white py-2.5 rounded-warm font-semibold text-sm hover:bg-daichi-forest/90 transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Saving..." : copy.publish}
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
                      Asking: ৳{selectedListing.asking_price_per_kg}/kg •{" "}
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
                      {submitting ? "Submitting..." : copy.submitBid}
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