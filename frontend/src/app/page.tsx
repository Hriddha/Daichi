"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Lenis from "lenis";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CloudSun,
  Leaf,
  LogOut,
  ScanLine,
  Store,
  Wallet,
} from "lucide-react";
import DaichiTerrainCanvas from "./components/landing/DaichiTerrainCanvas";

type StoredUser = {
  full_name: string;
  email: string;
  role: "farmer" | "bidder";
  region_or_org?: string;
};

const pillars = [
  {
    index: "01",
    region: "Bogura • Rajshahi • Rangpur",
    category: "Direct Exchange",
    title: "Direct Harvest Marketplace",
    subtitle: "Fair per-kg bidding, straight from the field.",
    description:
      "Publish harvest lots with grade, quantity, and pick-up window. Verified wholesale buyers submit transparent bids directly—removing broker markups before a single crate leaves the farm.",
    metricLabel: "Broker commission",
    metricValue: "0%",
    highlight: "Live competing offers compared side by side",
    href: "/marketplace",
    cta: "Visit marketplace",
    icon: Store,
    gradient: "from-[#263E34] via-[#3A5A49] to-[#5F7B62]",
  },
  {
    index: "02",
    region: "Field-Ready Computer Vision",
    category: "Crop Protection",
    title: "Leaf Health Scanner",
    subtitle: "A calm, immediate first look from one photo.",
    description:
      "Capture an affected leaf directly on a standard phone camera. Daichi identifies visible disease patterns and surfaces vetted organic and clinical interventions before blight spreads across an acre.",
    metricLabel: "Diagnostic turnaround",
    metricValue: "< 3 sec",
    highlight: "Curated treatment protocols for local crops",
    href: "/scanner",
    cta: "Open crop scanner",
    icon: ScanLine,
    gradient: "from-[#2E4639] via-[#4D6B55] to-[#879E7B]",
  },
  {
    index: "03",
    region: "Deterministic Farm Accounting",
    category: "Financial Clarity",
    title: "Seasonal Finance Ledger",
    subtitle: "Every seed receipt, payout, and loan milestone in view.",
    description:
      "Accepted marketplace deals and input expenses reconcile automatically with exact arithmetic—giving farmers clean seasonal profit statements and credible records for agricultural micro-finance.",
    metricLabel: "Ledger precision",
    metricValue: "100%",
    highlight: "Verified income trail built for rural credit",
    href: "/ledger",
    cta: "View your ledger",
    icon: Wallet,
    gradient: "from-[#35453C] via-[#5B6859] to-[#9B8265]",
  },
  {
    index: "04",
    region: "Hyperlocal Advisories",
    category: "Climate Readiness",
    title: "Harvest Risk Alerts",
    subtitle: "Know when to harvest early and when to hold.",
    description:
      "Pairs live regional rainfall, wind, and humidity telemetry with practical crop-stage recommendations so growers can shield standing produce ahead of sudden monsoon shifts.",
    metricLabel: "Early warning window",
    metricValue: "72 hrs",
    highlight: "District-level weather scoring & action steps",
    href: "/risk-alerts",
    cta: "Check field alerts",
    icon: CloudSun,
    gradient: "from-[#283B35] via-[#4C645C] to-[#C27D5E]",
  },
];

const commitments = [
  {
    ordinal: "first commitment",
    headline: "DIRECT FARM-GATE PRICING",
    detail: "Transparent competing buyer offers with zero middleman cuts.",
  },
  {
    ordinal: "second commitment",
    headline: "INSTANT CROP DIAGNOSTICS",
    detail: "Accessible leaf vision tools paired with trusted field remedies.",
  },
  {
    ordinal: "third commitment",
    headline: "EXACT SEASONAL LEDGERS",
    detail: "Deterministic cost, revenue, and loan tracking for every grower.",
  },
  {
    ordinal: "fourth commitment",
    headline: "PROACTIVE WEATHER SHIELD",
    detail: "Local risk alerts turned into clear, timely field decisions.",
  },
];

export default function LandingPage() {
  const [loggedInUser, setLoggedInUser] = useState<StoredUser | null>(null);
  const [activePillar, setActivePillar] = useState(0);

  // Lenis buttery-smooth scroll inertia (signature feel of AHS Hotel Assets)
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion) return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Session detection matching Daichi's exact localStorage keys
  useEffect(() => {
    const raw = localStorage.getItem("daichi_user");
    const token = localStorage.getItem("daichi_token");
    if (raw && token) {
      try {
        setLoggedInUser(JSON.parse(raw));
      } catch {
        setLoggedInUser(null);
      }
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("daichi_token");
    localStorage.removeItem("daichi_user");
    setLoggedInUser(null);
  };

  // Scene 1: Pinned Architectural Arch Portal + Three.js 3D Camera Flight
  const portalTrackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: portalRaw } = useScroll({
    target: portalTrackRef,
    offset: ["start start", "end end"],
  });
  const portalSmooth = useSpring(portalRaw, { stiffness: 95, damping: 24 });
  const portalProgressRef = useRef(0);

  useEffect(() => {
    return portalSmooth.on("change", (v) => {
      portalProgressRef.current = v;
    });
  }, [portalSmooth]);

  // Architectural parchment wall zooms seamlessly past the viewer (scale 1 -> 5.2)
  const archMaskScale = useTransform(portalSmooth, [0, 0.72], [1, 5.2]);
  const archMaskOpacity = useTransform(portalSmooth, [0.58, 0.76], [1, 0]);
  const introTextOpacity = useTransform(portalSmooth, [0, 0.24], [1, 0]);
  const introTextY = useTransform(portalSmooth, [0, 0.24], [0, -32]);
  const scrollHintOpacity = useTransform(portalSmooth, [0, 0.16], [1, 0]);
  const revealedCaptionOpacity = useTransform(portalSmooth, [0.56, 0.84], [0, 1]);
  const revealedCaptionY = useTransform(portalSmooth, [0.56, 0.84], [28, 0]);

  // Scene 2: Our Story parallax offset
  const storyRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: storyScroll } = useScroll({
    target: storyRef,
    offset: ["start end", "end start"],
  });
  const cardParallaxA = useTransform(storyScroll, [0, 1], [40, -40]);
  const cardParallaxB = useTransform(storyScroll, [0, 1], [-24, 48]);

  const currentPillar = pillars[activePillar];
  const PillarIcon = currentPillar.icon;

  const prevPillar = () =>
    setActivePillar((prev) => (prev - 1 + pillars.length) % pillars.length);
  const nextPillar = () =>
    setActivePillar((prev) => (prev + 1) % pillars.length);

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative min-h-screen overflow-x-clip bg-daichi-bg text-daichi-charcoal">
        {/* ================================================================ */}
        {/*  MINIMALIST ARCHITECTURAL HEADER (AHS Editorial Style)           */}
        {/* ================================================================ */}
        <header className="fixed inset-x-0 top-0 z-40 border-b border-daichi-forest/10 bg-daichi-bg/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-4 sm:px-10 lg:px-14">
            <Link
              href="/"
              className="group flex items-center gap-3"
              aria-label="Daichi home"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-daichi-forest text-daichi-bg transition-transform duration-500 group-hover:rotate-12">
                <Leaf aria-hidden="true" className="h-4 w-4" strokeWidth={1.6} />
              </span>
              <span className="font-serif text-2xl tracking-tight text-daichi-charcoal">
                daichi
              </span>
            </Link>

            <nav className="hidden items-center gap-9 text-[11px] font-medium uppercase tracking-[0.2em] text-daichi-muted md:flex">
              <a
                href="#our-story"
                className="transition-colors hover:text-daichi-forest"
              >
                Our Story
              </a>
              <a
                href="#platform"
                className="transition-colors hover:text-daichi-forest"
              >
                Platform
              </a>
              <a
                href="#commitments"
                className="transition-colors hover:text-daichi-forest"
              >
                Commitments
              </a>
            </nav>

            <div className="flex items-center gap-5">
              {loggedInUser ? (
                <>
                  <Link
                    href="/marketplace"
                    className="inline-flex items-center gap-2 rounded-full bg-daichi-forest px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-daichi-bg transition-colors hover:bg-[#22392F]"
                  >
                    <span>
                      Workspace ({loggedInUser.full_name.split(" ")[0]})
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-daichi-clay hover:underline"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="text-[11px] font-semibold uppercase tracking-[0.18em] text-daichi-charcoal transition-colors hover:text-daichi-forest"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 rounded-full border border-daichi-forest bg-daichi-forest px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-daichi-bg transition-colors hover:bg-[#22392F]"
                  >
                    <span>Get started</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        {/* ================================================================ */}
        {/*  SCENE 1: ARCHITECTURAL ARCH WINDOW + LIVE THREE.JS 3D VALLEY    */}
        {/* ================================================================ */}
        <section ref={portalTrackRef} className="relative h-[235vh]">
          <div className="sticky top-0 h-screen w-full overflow-hidden">
            {/* Full-Viewport Real-Time Three.js 3D Terraced Landscape */}
            <div className="absolute inset-0 z-0">
              <DaichiTerrainCanvas scrollProgressRef={portalProgressRef} />
            </div>

            {/* Architectural Parchment Wall with Tall Arched Window Cutout */}
            <motion.div
              style={{
                scale: archMaskScale,
                opacity: archMaskOpacity,
                transformOrigin: "50% 52%",
              }}
              className="pointer-events-none absolute inset-0 z-10 will-change-transform"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 1440 900"
                preserveAspectRatio="xMidYMid slice"
                className="h-full w-full"
              >
                {/* Warm parchment architectural wall with semicircular arch punched cleanly through */}
                <path
                  fillRule="evenodd"
                  fill="#FAF8F5"
                  d="M0,0 H1440 V900 H0 Z M530,760 L530,390 A190,190 0 0,1 910,390 L910,760 Z"
                />
                {/* Fine architectural bronze-forest inlay tracing the arch */}
                <path
                  fill="none"
                  stroke="#2D4A3E"
                  strokeOpacity="0.22"
                  strokeWidth="1.2"
                  d="M530,760 L530,390 A190,190 0 0,1 910,390 L910,760 Z"
                />
              </svg>
            </motion.div>

            {/* Initial Editorial Framing Around the Arch (Lifts Away on Scroll) */}
            <motion.div
              style={{ opacity: introTextOpacity, y: introTextY }}
              className="pointer-events-none absolute inset-0 z-20 mx-auto flex max-w-[1440px] flex-col justify-between px-6 pb-10 pt-24 sm:px-10 lg:px-14"
            >
              {/* Top Quiet Eyebrow Centered Above Arch */}
              <div className="text-center">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-daichi-sage">
                  Digital Agriculture — Bangladesh
                </p>
              </div>

              {/* Balanced Left & Right Editorial Wings Flanking the Arched Window */}
              <div className="my-auto grid items-center gap-8 lg:grid-cols-12">
                <div className="hidden lg:col-span-4 lg:block">
                  <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-daichi-clay">
                    Field Note / 01
                  </p>
                  <h1 className="font-serif text-5xl leading-[1.02] tracking-[-0.03em] text-daichi-charcoal xl:text-[3.5rem]">
                    Your harvest deserves{" "}
                    <span className="italic text-daichi-forest">
                      a fair market.
                    </span>
                  </h1>
                </div>

                {/* Center spacer aligns directly over the open 3D arched window */}
                <div className="text-center lg:col-span-4">
                  <h1 className="font-serif text-4xl leading-[1.02] tracking-[-0.03em] text-daichi-charcoal drop-shadow-[0_2px_16px_rgba(250,248,245,0.9)] lg:hidden">
                    Your harvest deserves{" "}
                    <span className="italic text-daichi-forest">
                      a fair market.
                    </span>
                  </h1>
                </div>

                <div className="pointer-events-auto hidden text-right lg:col-span-4 lg:block">
                  <p className="ml-auto max-w-xs text-sm leading-7 text-daichi-muted">
                    Sell directly to verified buyers, diagnose crop stress from
                    a leaf photo, and keep every harvest taka in view.
                  </p>
                  <div className="mt-6 flex justify-end">
                    <Link
                      href={loggedInUser ? "/marketplace" : "/login"}
                      className="inline-flex items-center gap-2.5 border-b border-daichi-forest pb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-daichi-forest transition-colors hover:border-daichi-clay hover:text-daichi-clay"
                    >
                      <span>
                        {loggedInUser ? "Enter marketplace" : "Find a buyer"}
                      </span>
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Bottom Signature AHS "scroll & explore" Cue */}
              <motion.div
                style={{ opacity: scrollHintOpacity }}
                className="flex flex-col items-center gap-3 text-center"
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-daichi-forest/80">
                  scroll &amp; explore
                </span>
                <span className="h-7 w-px bg-gradient-to-b from-daichi-forest/70 to-transparent" />
              </motion.div>
            </motion.div>

            {/* Full-Bleed Panoramic 3D Valley Caption (Revealed After Stepping Through the Arch) */}
            <motion.div
              style={{ opacity: revealedCaptionOpacity, y: revealedCaptionY }}
              className="pointer-events-auto absolute inset-x-0 bottom-8 z-20 mx-auto max-w-[1440px] px-6 sm:bottom-12 sm:px-10 lg:px-14"
            >
              <div className="flex flex-col justify-between gap-5 rounded-2xl border border-white/60 bg-daichi-bg/80 px-6 py-5 backdrop-blur-xl sm:flex-row sm:items-end sm:px-8 sm:py-6">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-daichi-clay">
                    Direct Farm Intelligence
                  </p>
                  <p className="mt-1 font-serif text-2xl italic tracking-tight text-daichi-forest sm:text-4xl">
                    From field to fair deal.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href={loggedInUser ? "/marketplace" : "/login"}
                    className="inline-flex items-center gap-2.5 rounded-full bg-daichi-forest px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-daichi-bg transition-colors hover:bg-[#22392F]"
                  >
                    <span>
                      {loggedInUser ? "Go to marketplace" : "Start selling"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ================================================================ */}
        {/*  SCENE 2: OUR STORY — EDITORIAL SPLIT + VISION & MISSION         */}
        {/* ================================================================ */}
        <section
          id="our-story"
          ref={storyRef}
          className="relative z-10 border-t border-daichi-forest/15 bg-daichi-bg"
        >
          <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 lg:px-14 lg:py-36">
            <div className="grid gap-14 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-daichi-clay">
                  Our Story
                </p>
                <h2 className="mt-5 font-serif text-[clamp(2.5rem,5vw,4.5rem)] leading-[1.02] tracking-[-0.035em] text-daichi-charcoal">
                  A fairer legacy for{" "}
                  <span className="italic text-daichi-forest">
                    Bangladesh&apos;s growers.
                  </span>
                </h2>
                <p className="mt-8 max-w-xl text-base leading-8 text-daichi-muted sm:text-lg">
                  Daichi was built around a quiet observation: farmers carry the
                  hardest physical and climate risk in the food chain, yet have
                  the least visibility into buyer pricing, crop health early
                  warnings, and seasonal cash flow.
                </p>
                <p className="mt-5 max-w-xl text-base leading-8 text-daichi-muted">
                  We bring direct buyer bidding, computer-vision plant checks,
                  exact farm ledgers, and local weather advisories together in
                  one calm workspace—designed for real field conditions.
                </p>
              </div>

              {/* Asymmetric Parallax Editorial Stat Cards */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                <motion.div
                  style={{ y: cardParallaxA }}
                  className="border border-daichi-forest/15 bg-[#F4F0E7] p-8 will-change-transform"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-daichi-sage">
                    Direct Exchange
                  </p>
                  <p className="mt-3 font-serif text-6xl tracking-tight text-daichi-forest">
                    0%
                  </p>
                  <p className="mt-3 text-sm leading-6 text-daichi-muted">
                    Middleman commission taken between your published harvest
                    lot and verified buyer bids.
                  </p>
                </motion.div>

                <motion.div
                  style={{ y: cardParallaxB }}
                  className="border border-daichi-forest bg-daichi-forest p-8 text-daichi-bg will-change-transform"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-emerald-300">
                    Unified Workspace
                  </p>
                  <p className="mt-3 font-serif text-6xl tracking-tight">
                    4-in-1
                  </p>
                  <p className="mt-3 text-sm leading-6 text-daichi-bg/80">
                    Marketplace, crop vision scanner, farm finance ledger, and
                    weather risk alerts working off one farm profile.
                  </p>
                </motion.div>
              </div>
            </div>

            {/* AHS-Style Vision & Mission Architectural Split */}
            <div className="mt-24 grid gap-10 border-t border-daichi-forest/15 pt-14 md:grid-cols-2 lg:gap-20">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-daichi-clay">
                  Vision
                </p>
                <h3 className="mt-3 font-serif text-3xl tracking-tight text-daichi-charcoal">
                  Pioneering transparent agriculture.
                </h3>
                <p className="mt-4 max-w-lg text-sm leading-7 text-daichi-muted sm:text-base">
                  To build a nationwide direct-to-buyer network where every
                  grower commands fair market value, protects yields early, and
                  builds verifiable financial history season after season.
                </p>
              </div>

              <div className="border-t border-daichi-forest/15 pt-10 md:border-l md:border-t-0 md:pl-12 md:pt-0 lg:pl-16">
                <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-daichi-sage">
                  Mission
                </p>
                <h3 className="mt-3 font-serif text-3xl tracking-tight text-daichi-charcoal">
                  Practical tools that respect your work.
                </h3>
                <p className="mt-4 max-w-lg text-sm leading-7 text-daichi-muted sm:text-base">
                  To deliver clear, fast, low-friction digital tools that work
                  on everyday phones—turning crop photos, buyer offers, and
                  weather signals into confident daily decisions.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/*  SCENE 3: THE PLATFORM — INTERACTIVE AHS GALLERY (← →)           */}
        {/* ================================================================ */}
        <section
          id="platform"
          className="relative z-10 border-y border-daichi-forest/15 bg-[#F2EDE3]"
        >
          <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
            <div className="mb-14 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-daichi-clay">
                  The Daichi Collection
                </p>
                <h2 className="mt-3 font-serif text-4xl tracking-tight text-daichi-charcoal sm:text-5xl">
                  Four pillars. One harvest record.
                </h2>
              </div>

              {/* AHS-Style Circular ← → Controls */}
              <div className="flex items-center gap-3">
                <span className="mr-2 font-mono text-xs tracking-widest text-daichi-muted">
                  {currentPillar.index} / 0{pillars.length}
                </span>
                <button
                  type="button"
                  onClick={prevPillar}
                  aria-label="Previous platform tool"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-daichi-forest/25 text-daichi-forest transition-colors hover:bg-daichi-forest hover:text-daichi-bg"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={nextPillar}
                  aria-label="Next platform tool"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-daichi-forest/25 text-daichi-forest transition-colors hover:bg-daichi-forest hover:text-daichi-bg"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
              {/* Left Editorial Directory Rail */}
              <div className="flex flex-col justify-between divide-y divide-daichi-forest/15 border-y border-daichi-forest/15 lg:col-span-5">
                {pillars.map((item, idx) => {
                  const selected = idx === activePillar;
                  return (
                    <button
                      key={item.index}
                      type="button"
                      onClick={() => setActivePillar(idx)}
                      className={`group flex w-full cursor-pointer items-center justify-between py-6 text-left transition-all ${
                        selected
                          ? "text-daichi-forest"
                          : "text-daichi-muted hover:text-daichi-charcoal"
                      }`}
                    >
                      <div className="flex items-baseline gap-5">
                        <span className="font-mono text-xs text-daichi-clay">
                          {item.index}
                        </span>
                        <div>
                          <span className="block font-serif text-2xl tracking-tight sm:text-3xl">
                            {item.title}
                          </span>
                          <span className="mt-1 block text-[11px] uppercase tracking-[0.16em] opacity-75">
                            {item.category}
                          </span>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition-transform duration-300 ${
                          selected
                            ? "translate-x-0 text-daichi-forest"
                            : "-translate-x-2 opacity-0 group-hover:translate-x-0 group-hover:opacity-60"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Right Featured Architectural Card */}
              <div className="lg:col-span-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentPillar.index}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{
                      duration: 0.45,
                      ease: [0.22, 1, 0.36, 1] as const,
                    }}
                    className="flex h-full flex-col justify-between border border-daichi-forest/15 bg-daichi-bg"
                  >
                    {/* Atmospheric Architectural Header Band */}
                    <div
                      className={`relative flex min-h-[210px] flex-col justify-between overflow-hidden bg-gradient-to-br ${currentPillar.gradient} p-7 text-daichi-bg sm:p-9`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-daichi-bg/80">
                          {currentPillar.region}
                        </span>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur-md">
                          <PillarIcon className="h-4 w-4" strokeWidth={1.6} />
                        </span>
                      </div>

                      <div className="mt-8 flex items-end justify-between gap-4">
                        <div>
                          <p className="font-serif text-3xl italic tracking-tight sm:text-4xl">
                            {currentPillar.subtitle}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-[10px] uppercase tracking-[0.18em] text-daichi-bg/75">
                            {currentPillar.metricLabel}
                          </span>
                          <span className="font-serif text-3xl sm:text-4xl">
                            {currentPillar.metricValue}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Clean Editorial Body */}
                    <div className="flex flex-1 flex-col justify-between p-7 sm:p-9">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-daichi-sage">
                          {currentPillar.highlight}
                        </p>
                        <p className="mt-4 max-w-xl text-sm leading-7 text-daichi-muted sm:text-base">
                          {currentPillar.description}
                        </p>
                      </div>

                      <div className="mt-8 flex items-center justify-between border-t border-daichi-forest/15 pt-6">
                        <span className="font-mono text-xs text-daichi-muted">
                          DAICHI / MODULE {currentPillar.index}
                        </span>
                        <Link
                          href={loggedInUser ? currentPillar.href : "/login"}
                          className="inline-flex items-center gap-2.5 rounded-full bg-daichi-forest px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-daichi-bg transition-colors hover:bg-[#22392F]"
                        >
                          <span>{currentPillar.cta}</span>
                          <ArrowUpRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/*  SCENE 4: "DRIVEN BY COMMITMENT TO:" (EXACT AHS TYPOGRAPHIC BAND)*/}
        {/* ================================================================ */}
        <section
          id="commitments"
          className="relative z-10 bg-daichi-bg py-24 lg:py-36"
        >
          <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14">
            <div className="mb-14 max-w-xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-daichi-clay">
                Commitment to Excellence
              </p>
              <h2 className="mt-3 font-serif text-3xl tracking-tight text-daichi-charcoal sm:text-4xl">
                Every tool in Daichi is driven by commitment to:
              </h2>
            </div>

            <div className="divide-y divide-daichi-forest/15 border-y border-daichi-forest/15">
              {commitments.map((item) => (
                <motion.div
                  key={item.ordinal}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.35 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="group grid items-baseline gap-4 py-8 transition-colors hover:bg-[#F4F0E7]/70 sm:px-4 md:grid-cols-12 md:py-10"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-daichi-clay md:col-span-3">
                    {item.ordinal}
                  </span>
                  <h3 className="font-serif text-2xl tracking-tight text-daichi-charcoal transition-transform duration-300 group-hover:translate-x-1.5 sm:text-3xl md:col-span-5 lg:text-4xl">
                    {item.headline}
                  </h3>
                  <p className="text-sm leading-6 text-daichi-muted md:col-span-4 md:text-right">
                    {item.detail}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/*  SCENE 5: AHS SIGNATURE REPEATING MARQUEE + MINIMAL FOOTER       */}
        {/* ================================================================ */}
        <footer className="relative z-10 overflow-hidden bg-daichi-forest text-daichi-bg">
          <div className="mx-auto max-w-[1440px] px-6 pt-16 sm:px-10 lg:px-14">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-emerald-300/90">
              Connect &amp; Start Your Season
            </p>
          </div>

          <Link
            href={loggedInUser ? "/marketplace" : "/login"}
            className="group mt-6 block overflow-hidden border-y border-white/15 py-8"
          >
            <motion.div
              animate={{ x: ["0%", "-50%"] }}
              transition={{ duration: 24, ease: "linear", repeat: Infinity }}
              className="flex w-max items-center gap-12 whitespace-nowrap group-hover:[animation-play-state:paused]"
            >
              {[0, 1].map((dup) => (
                <div key={dup} className="flex items-center gap-12">
                  {[
                    "from field to fair deal",
                    "daichi.agri",
                    "enter workspace",
                    "from field to fair deal",
                    "daichi.agri",
                  ].map((text, i) => (
                    <span
                      key={`${dup}-${i}`}
                      className="flex items-center gap-12 font-serif text-4xl italic tracking-tight text-daichi-bg transition-colors group-hover:text-emerald-200 sm:text-6xl lg:text-7xl"
                    >
                      <span>{text}</span>
                      <span className="h-2 w-2 rounded-full bg-daichi-clay" />
                    </span>
                  ))}
                </div>
              ))}
            </motion.div>
          </Link>

          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-6 py-10 text-[11px] uppercase tracking-[0.18em] text-daichi-bg/70 sm:px-10 md:flex-row md:items-center lg:px-14">
            <nav className="flex flex-wrap items-center gap-x-7 gap-y-2">
              <Link href="/" className="transition-colors hover:text-white">
                Home
              </Link>
              <Link
                href={loggedInUser ? "/marketplace" : "/login"}
                className="transition-colors hover:text-white"
              >
                Marketplace
              </Link>
              <Link
                href={loggedInUser ? "/scanner" : "/login"}
                className="transition-colors hover:text-white"
              >
                Scanner
              </Link>
              <Link
                href={loggedInUser ? "/ledger" : "/login"}
                className="transition-colors hover:text-white"
              >
                Ledger
              </Link>
              <Link
                href={loggedInUser ? "/risk-alerts" : "/login"}
                className="transition-colors hover:text-white"
              >
                Risk Alerts
              </Link>
            </nav>

            <p>© 2026 Daichi Digital Agriculture</p>
          </div>
        </footer>
      </main>
    </MotionConfig>
  );
}