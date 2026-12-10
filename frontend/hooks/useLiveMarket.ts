"use client";

import { useCallback, useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export type LivePriceItem = {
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

export function useLiveMarket(enableStream = true) {
  const [prices, setPrices] = useState<LivePriceItem[]>([]);
  const [sourceUsed, setSourceUsed] = useState<string>("Connecting...");
  const [syncedAt, setSyncedAt] = useState<string>("");
  const [isLive, setIsLive] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPrices = useCallback(async (force = false) => {
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/live-market/prices${force ? "?force=true" : ""}`
      );
      if (!res.ok) throw new Error("Failed to load live market prices.");
      const data = await res.json();
      setPrices(data.items || []);
      setSourceUsed(data.source_used || "PostgreSQL Cache");
      setSyncedAt(data.synced_at || "");
      setIsLive(Boolean(data.live));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Live market unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/live-market/sync`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Live sync failed.");
      setPrices(data.items || []);
      setSourceUsed(data.source_used || "DAM Live");
      setSyncedAt(data.synced_at || "");
      setIsLive(Boolean(data.live));
      return data;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sync failed.");
      return null;
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchPrices(false);

    if (!enableStream) return;
    const es = new EventSource(`${API_BASE}/api/live-market/stream`);
    es.addEventListener("prices", (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data);
        if (Array.isArray(parsed.items)) {
          setPrices(parsed.items);
          setSourceUsed(parsed.source_used || "Live Stream");
          setSyncedAt(parsed.synced_at || "");
          setIsLive(Boolean(parsed.live));
        }
      } catch {
        // Ignore malformed heartbeat
      }
    });

    return () => es.close();
  }, [fetchPrices, enableStream]);

  const findBenchmark = useCallback(
    (cropName: string) => {
      const q = cropName.trim().toLowerCase();
      if (q.length < 2) return null;
      return (
        prices.find(
          (item) =>
            item.commodity_name.toLowerCase().includes(q) ||
            q.includes(item.commodity_name.toLowerCase()) ||
            (item.commodity_name_bn && item.commodity_name_bn.includes(cropName.trim()))
        ) || null
      );
    },
    [prices]
  );

  return {
    prices,
    sourceUsed,
    syncedAt,
    isLive,
    loading,
    syncing,
    error,
    syncNow,
    findBenchmark,
  };
}