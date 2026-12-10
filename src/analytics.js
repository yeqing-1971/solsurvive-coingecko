/**
 * SolSurvive — Pure Quantitative Analytics, Editorial Story & SVG Chart Engine
 * Zero external dependencies. Designed for Cloudflare Workers & Node 24 tests.
 *
 * Market & Onchain Data powered by CoinGecko API (https://www.coingecko.com/en/api)
 */

export const COINGECKO_ATTRIBUTION = "Market & Onchain Data powered by CoinGecko API";
export const COINGECKO_API_URL = "https://www.coingecko.com/en/api";

export const COHORT_ORDER = ["0-24h", "1-7d", "7-30d", "30d+"];

export const COHORT_LABELS = {
  "0-24h": "0–24 Hours (Launch Window)",
  "1-7d": "1–7 Days (First-Week Filter)",
  "7-30d": "7–30 Days (Post-Hype Survival)",
  "30d+": "30+ Days (Graduated Survivors)",
};

export const DEX_BUCKETS = [
  "pumpswap",
  "raydium-clmm",
  "raydium",
  "meteora",
  "orca",
  "other",
];

export const TRACKED_NARRATIVE_IDS = [
  "real-world-assets-rwa",
  "artificial-intelligence",
  "depin",
  "ai-agents",
  "solana-meme-coins",
  "pump-fun",
  "token-2022",
  "solana-ecosystem",
];

export const LP_LABEL_REGEX = /^(lp|pool|vault|amm)$/i;

export const LP_KEYWORD_REGEX =
  /\b(lp|pool|vault|bonding\s*curve|liquidity|amm)\b|raydium|orca|meteora|pump\.?fun|pumpswap|whirlpool|lifinity|phoenix|openbook|dlmm|clmm/i;

export const SOLANA_ADDRESS_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(value) {
  return typeof value === "string" && SOLANA_ADDRESS_REGEX.test(value.trim());
}

export function round2(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function round4(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

export function toNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/[%,$_\s]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function computeMedian(values) {
  const nums = values
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2 === 1) return round2(nums[mid]);
  return round2((nums[mid - 1] + nums[mid]) / 2);
}

export function extractMintFromTokenId(tokenId) {
  if (!tokenId || typeof tokenId !== "string") return "";
  return tokenId.startsWith("solana_") ? tokenId.slice("solana_".length) : tokenId;
}

export function classifyDex(dexId) {
  const raw = String(dexId || "").toLowerCase().trim();
  if (!raw) return "other";
  if (raw.includes("pump")) return "pumpswap";
  if (raw.includes("raydium") && raw.includes("clmm")) return "raydium-clmm";
  if (raw.includes("raydium")) return "raydium";
  if (raw.includes("meteora")) return "meteora";
  if (raw.includes("orca")) return "orca";
  return "other";
}

export function shortenAddress(addr, head = 4, tail = 4) {
  if (!addr || typeof addr !== "string") return "—";
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatUsd(val) {
  const n = toNumber(val, 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  if (abs === 0) return "$0.00";
  return `${sign}$${abs.toFixed(4)}`;
}

export function formatPrice(val) {
  const n = toNumber(val, 0);
  if (n <= 0) return "$0.00";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.01) return `$${n.toFixed(5)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toExponential(2)}`;
}

export function formatPct(val, includePlus = true) {
  const n = toNumber(val, 0);
  const sign = includePlus && n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

export function normalizePool(rawPool, includedMap = {}, nowMs = Date.now()) {
  if (!rawPool || typeof rawPool !== "object") return null;
  if (rawPool._normalized === true) return rawPool;

  const attrs = rawPool.attributes || rawPool;
  const rels = rawPool.relationships || {};
  const dexRaw = rels.dex?.data?.id || rawPool.dexRaw || rawPool.dex || attrs.dex_id || "";
  const baseTokenId = rels.base_token?.data?.id || rawPool.baseTokenId || "";
  const mint = rawPool.mint || extractMintFromTokenId(baseTokenId);

  const includedToken = baseTokenId ? includedMap[baseTokenId]?.attributes : null;
  const includedDex = rels.dex?.data?.id ? includedMap[rels.dex.data.id]?.attributes : null;

  const name = String(attrs.name || rawPool.name || "Unknown Pool");
  const fallbackSymbol = name.includes("/") ? name.split("/")[0].trim() : name;

  const poolCreatedAt = attrs.pool_created_at || rawPool.poolCreatedAt || null;
  let ageHours = null;
  if (poolCreatedAt) {
    const parsedMs = Date.parse(poolCreatedAt);
    if (Number.isFinite(parsedMs)) {
      ageHours = round2(Math.max(0, (nowMs - parsedMs) / 3600000));
    }
  }

  const reserveUsd = Math.max(0, toNumber(attrs.reserve_in_usd ?? rawPool.reserveUsd, 0));
  const volume24h = Math.max(0, toNumber(attrs.volume_usd?.h24 ?? rawPool.volume24h, 0));
  const buys24h = Math.max(0, toNumber(attrs.transactions?.h24?.buys ?? rawPool.buys24h, 0));
  const sells24h = Math.max(0, toNumber(attrs.transactions?.h24?.sells ?? rawPool.sells24h, 0));

  return {
    _normalized: true,
    id: rawPool.id || (attrs.address ? `solana_${attrs.address}` : ""),
    address: attrs.address || rawPool.address || "",
    name,
    symbol: includedToken?.symbol || rawPool.symbol || fallbackSymbol,
    tokenName: includedToken?.name || rawPool.tokenName || fallbackSymbol,
    poolCreatedAt,
    ageHours,
    priceUsd: Math.max(0, toNumber(attrs.base_token_price_usd ?? rawPool.priceUsd, 0)),
    fdvUsd: Math.max(0, toNumber(attrs.fdv_usd ?? rawPool.fdvUsd, 0)),
    marketCapUsd:
      attrs.market_cap_usd !== null && attrs.market_cap_usd !== undefined
        ? Math.max(0, toNumber(attrs.market_cap_usd, 0))
        : rawPool.marketCapUsd ?? null,
    reserveUsd: round2(reserveUsd),
    priceChange24h: round2(toNumber(attrs.price_change_percentage?.h24 ?? rawPool.priceChange24h, 0)),
    volume24h: round2(volume24h),
    buys24h: Math.round(buys24h),
    sells24h: Math.round(sells24h),
    buySellRatio: sells24h > 0 ? round2(buys24h / sells24h) : buys24h > 0 ? round2(buys24h) : 0,
    volumeToReserveRatio: reserveUsd > 0 ? round2(volume24h / reserveUsd) : 0,
    dexRaw,
    dexName: includedDex?.name || dexRaw || "Unknown DEX",
    dexCategory: classifyDex(dexRaw),
    baseTokenId,
    mint,
  };
}

export function bucketPoolsByAge(pools, nowMs = Date.now()) {
  const buckets = { "0-24h": [], "1-7d": [], "7-30d": [], "30d+": [] };
  const seen = new Set();
  for (const raw of pools || []) {
    const p = normalizePool(raw, {}, nowMs);
    if (!p || !p.address || seen.has(p.address)) continue;
    seen.add(p.address);
    const age = p.ageHours;
    if (age === null || age <= 24) buckets["0-24h"].push(p);
    else if (age <= 168) buckets["1-7d"].push(p);
    else if (age <= 720) buckets["7-30d"].push(p);
    else buckets["30d+"].push(p);
  }
  return buckets;
}

export function computeCohortSurvival(cohortMap, liquidityThresholds = [10000, 50000, 250000], options = {}) {
  const nowMs = options.nowMs || Date.now();
  const thresholds = [...liquidityThresholds]
    .map((t) => Math.max(0, Number(t)))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);

  const orderedKeys = [
    ...COHORT_ORDER,
    ...Object.keys(cohortMap || {}).filter((k) => !COHORT_ORDER.includes(k)),
  ];

  const cohorts = {};
  let totalPoolsAnalyzed = 0;
  let totalCohortVolume24hUsd = 0;
  let totalCohortReserveUsd = 0;

  for (const key of orderedKeys) {
    const rawList = Array.isArray(cohortMap?.[key]) ? cohortMap[key] : [];
    const pools = rawList.map((item) => normalizePool(item, {}, nowMs)).filter(Boolean);
    const sampleSize = pools.length;
    totalPoolsAnalyzed += sampleSize;

    const reserves = pools.map((p) => p.reserveUsd);
    const volumes = pools.map((p) => p.volume24h);
    const totalReserveUsd = round2(reserves.reduce((acc, v) => acc + v, 0));
    const totalVolume24hUsd = round2(volumes.reduce((acc, v) => acc + v, 0));
    totalCohortVolume24hUsd += totalVolume24hUsd;
    totalCohortReserveUsd += totalReserveUsd;

    const totalBuys24h = pools.reduce((acc, p) => acc + p.buys24h, 0);
    const totalSells24h = pools.reduce((acc, p) => acc + p.sells24h, 0);
    const totalTx = totalBuys24h + totalSells24h;

    const survivalByThreshold = {};
    for (const threshold of thresholds) {
      const survivorsCount = pools.filter((p) => p.reserveUsd >= threshold).length;
      const survivalRatePct = sampleSize > 0 ? round2((survivorsCount / sampleSize) * 100) : 0;
      survivalByThreshold[String(threshold)] = {
        thresholdUsd: threshold,
        survivorsCount,
        belowThresholdCount: sampleSize - survivorsCount,
        survivalRatePct,
        failureRatePct: sampleSize > 0 ? round2(100 - survivalRatePct) : 0,
      };
    }

    const dexCounts = {};
    const dexVolumes = {};
    for (const bucket of DEX_BUCKETS) {
      dexCounts[bucket] = 0;
      dexVolumes[bucket] = 0;
    }
    for (const p of pools) {
      const bucket = DEX_BUCKETS.includes(p.dexCategory) ? p.dexCategory : "other";
      dexCounts[bucket] += 1;
      dexVolumes[bucket] += p.volume24h;
    }

    const dexShare = {};
    for (const bucket of DEX_BUCKETS) {
      dexShare[bucket] = {
        count: dexCounts[bucket],
        sharePct: sampleSize > 0 ? round2((dexCounts[bucket] / sampleSize) * 100) : 0,
        volume24hUsd: round2(dexVolumes[bucket]),
        volumeSharePct: totalVolume24hUsd > 0 ? round2((dexVolumes[bucket] / totalVolume24hUsd) * 100) : 0,
      };
    }

    const matureAmmSharePct = round2(
      dexShare["raydium-clmm"].sharePct +
        dexShare.raydium.sharePct +
        dexShare.meteora.sharePct +
        dexShare.orca.sharePct
    );

    const topPools = [...pools]
      .sort((a, b) => b.volume24h - a.volume24h)
      .slice(0, 6)
      .map((p) => ({
        address: p.address,
        mint: p.mint,
        name: p.name,
        symbol: p.symbol,
        dex: p.dexRaw || p.dexCategory,
        dexCategory: p.dexCategory,
        priceUsd: p.priceUsd,
        reserveUsd: p.reserveUsd,
        volume24h: p.volume24h,
        fdvUsd: p.fdvUsd,
        priceChange24h: p.priceChange24h,
        buys24h: p.buys24h,
        sells24h: p.sells24h,
        buySellRatio: p.buySellRatio,
        poolCreatedAt: p.poolCreatedAt,
      }));

    cohorts[key] = {
      cohort: key,
      label: COHORT_LABELS[key] || key,
      sampleSize,
      survivalByThreshold,
      medianReserveUsd: computeMedian(reserves),
      meanReserveUsd: sampleSize > 0 ? round2(totalReserveUsd / sampleSize) : 0,
      totalReserveUsd,
      totalVolume24hUsd,
      medianVolume24hUsd: computeMedian(volumes),
      totalBuys24h,
      totalSells24h,
      buySellRatio: totalSells24h > 0 ? round2(totalBuys24h / totalSells24h) : totalBuys24h > 0 ? round2(totalBuys24h) : 0,
      buySharePct: totalTx > 0 ? round2((totalBuys24h / totalTx) * 100) : 0,
      dexShare,
      pumpswapSharePct: dexShare.pumpswap.sharePct,
      matureAmmSharePct,
      topPools,
    };
  }

  const kaplanMeier = {};
  for (const threshold of thresholds) {
    const key = String(threshold);
    let cumulativeSurvival = 1.0;
    const series = [];
    for (let i = 0; i < orderedKeys.length; i++) {
      const cohortKey = orderedKeys[i];
      const c = cohorts[cohortKey];
      const metric = c.survivalByThreshold[key];
      const passProb = c.sampleSize > 0 ? metric.survivorsCount / c.sampleSize : 0;
      const checkpointHazard = c.sampleSize > 0 ? 1 - passProb : 0;
      if (c.sampleSize > 0) cumulativeSurvival = cumulativeSurvival * passProb;
      const prevCohortPassPct = i > 0 ? series[i - 1].cohortSurvivalRatePct : metric.survivalRatePct;
      series.push({
        cohort: cohortKey,
        label: c.label,
        sampleSize: c.sampleSize,
        survivorsCount: metric.survivorsCount,
        cohortSurvivalRatePct: metric.survivalRatePct,
        checkpointHazardPct: round2(checkpointHazard * 100),
        kmCumulativeSurvivalPct: round2(cumulativeSurvival * 100),
        stepDeltaPct: round2(metric.survivalRatePct - prevCohortPassPct),
        medianReserveUsd: c.medianReserveUsd,
      });
    }
    kaplanMeier[key] = series;
  }

  const fresh = cohorts["0-24h"];
  const mature = cohorts["30d+"];
  const pumpswapShare0_24h = fresh?.pumpswapSharePct ?? 0;
  const pumpswapShare30d = mature?.pumpswapSharePct ?? 0;
  const matureAmm0_24h = fresh?.matureAmmSharePct ?? 0;
  const matureAmm30d = mature?.matureAmmSharePct ?? 0;
  const medianReserveMultiple =
    fresh && fresh.medianReserveUsd > 0 && mature
      ? round2(mature.medianReserveUsd / fresh.medianReserveUsd)
      : 0;

  const defaultThresholdKey = thresholds.includes(50000) ? "50000" : String(thresholds[0] ?? 10000);
  const kmDefaultSeries = kaplanMeier[defaultThresholdKey] || [];
  const km30dSurvivalPct =
    kmDefaultSeries.length > 0 ? kmDefaultSeries[kmDefaultSeries.length - 1].kmCumulativeSurvivalPct : 0;

  const graduationCliff = {
    pumpswapShare0_24hPct: pumpswapShare0_24h,
    pumpswapShare30dPct: pumpswapShare30d,
    pumpswapShareDeltaPct: round2(pumpswapShare30d - pumpswapShare0_24h),
    matureAmmShare0_24hPct: matureAmm0_24h,
    matureAmmShare30dPct: matureAmm30d,
    matureAmmShareDeltaPct: round2(matureAmm30d - matureAmm0_24h),
    medianReserve0_24hUsd: fresh?.medianReserveUsd ?? 0,
    medianReserve30dUsd: mature?.medianReserveUsd ?? 0,
    medianReserveMultiple,
    kmCumulative30dAtDefaultThresholdPct: km30dSurvivalPct,
    defaultThresholdUsd: Number(defaultThresholdKey),
  };

  const headlineInsight = buildSurvivalHeadline(cohorts, graduationCliff);

  return {
    generatedAt: new Date(nowMs).toISOString(),
    thresholds,
    cohortOrder: orderedKeys,
    summary: {
      totalPoolsAnalyzed,
      totalCohortVolume24hUsd: round2(totalCohortVolume24hUsd),
      totalCohortReserveUsd: round2(totalCohortReserveUsd),
    },
    cohorts,
    kaplanMeier,
    graduationCliff,
    headlineInsight,
    methodologyNote:
      "Each age cohort samples top active Solana pools sorted by 24h USD volume from CoinGecko Analyst megafilter. Cohort Survival Rate measures the exact percentage of sampled pools sustaining liquidity at or above the selected USD reserve bar; Kaplan-Meier Cumulative Survival compounds checkpoint pass rates across age gates (0-24h -> 1-7d -> 7-30d -> 30d+). Because older cohorts filter for pools still generating active top volume, rising median reserves in 30d+ quantify real survivorship & DEX graduation stratification.",
    attribution: COINGECKO_ATTRIBUTION,
    attributionUrl: COINGECKO_API_URL,
  };
}

function buildSurvivalHeadline(cohorts, cliff) {
  const c0 = cohorts["0-24h"];
  const c30 = cohorts["30d+"];
  if (!c0 || !c30 || c0.sampleSize === 0 || c30.sampleSize === 0) {
    return {
      title: "The Solana Launchpad Graduation Cliff: Live Cohort Readout",
      subtitle: "Tracking real-time liquidity persistence and DEX venue migration across Solana pool age cohorts.",
    };
  }
  const multText =
    cliff.medianReserveMultiple > 0
      ? `${cliff.medianReserveMultiple}x deeper median liquidity`
      : `${formatUsd(cliff.medianReserve30dUsd)} median liquidity`;
  return {
    title: `The Solana Graduation Cliff: 30d+ Survivors Hold ${multText} (${formatUsd(cliff.medianReserve30dUsd)} vs ${formatUsd(cliff.medianReserve0_24hUsd)})`,
    subtitle: `PumpSwap accounts for ${cliff.pumpswapShare0_24hPct}% of active 0–24h pools vs ${cliff.pumpswapShare30dPct}% among 30d+ survivors, while mature AMMs (Raydium, Meteora, Orca) hold ${cliff.matureAmmShare30dPct}% of 30d+ volume leaders.`,
  };
}

export function computeHolderConcentration(holders) {
  const list = Array.isArray(holders) ? holders : [];
  const normalized = list
    .map((h, idx) => {
      const label = h?.label ? String(h.label).trim() : "";
      const percentage = Math.max(0, round4(toNumber(h?.percentage, 0)));
      const isLp =
        Boolean(h?.isLp) ||
        (label.length > 0 && (LP_LABEL_REGEX.test(label) || LP_KEYWORD_REGEX.test(label)));
      return {
        rank: Number.isFinite(Number(h?.rank)) ? Number(h.rank) : idx + 1,
        address: String(h?.address || ""),
        shortAddress: shortenAddress(String(h?.address || ""), 5, 4),
        label: label || (isLp ? "LP Pool" : "Wallet / EOA"),
        isLp,
        amount: toNumber(h?.amount, 0),
        percentage: round2(percentage),
        valueUsd: round2(Math.max(0, toNumber(h?.value ?? h?.valueUsd, 0))),
      };
    })
    .filter((h) => h.address.length > 0 || h.percentage > 0)
    .sort((a, b) => b.percentage - a.percentage);

  const holderCount = normalized.length;
  if (holderCount === 0) {
    return {
      holderCount: 0, lpHolderCount: 0, nonLpHolderCount: 0,
      totalTop10Pct: 0, nonLpTop10Pct: 0, lpPct: 0, top1NonLpPct: 0,
      hhi: 0, totalHhi: 0, riskTier: "UNAVAILABLE", holders: [],
    };
  }

  const top10Overall = normalized.slice(0, 10);
  const lpHolders = normalized.filter((h) => h.isLp);
  const nonLpHolders = normalized.filter((h) => !h.isLp);
  const top10NonLp = nonLpHolders.slice(0, 10);

  const totalTop10Pct = round2(Math.min(100, top10Overall.reduce((acc, h) => acc + h.percentage, 0)));
  const lpPct = round2(Math.min(100, lpHolders.reduce((acc, h) => acc + h.percentage, 0)));
  const nonLpTop10Pct = round2(Math.min(100, top10NonLp.reduce((acc, h) => acc + h.percentage, 0)));
  const top1NonLpPct = nonLpHolders.length > 0 ? round2(nonLpHolders[0].percentage) : 0;

  const hhi = round2(nonLpHolders.reduce((acc, h) => acc + h.percentage * h.percentage, 0));
  const totalHhi = round2(normalized.reduce((acc, h) => acc + h.percentage * h.percentage, 0));

  let riskTier = "DISTRIBUTED";
  if (nonLpTop10Pct >= 50 || top1NonLpPct >= 25 || hhi >= 2500) riskTier = "CRITICAL_WHALE";
  else if (nonLpTop10Pct >= 30 || top1NonLpPct >= 12 || hhi >= 1500) riskTier = "CONCENTRATED";
  else if (nonLpTop10Pct >= 15 || hhi >= 500) riskTier = "MODERATE";

  return {
    holderCount, lpHolderCount: lpHolders.length, nonLpHolderCount: nonLpHolders.length,
    totalTop10Pct, nonLpTop10Pct, lpPct, top1NonLpPct, hhi, totalHhi, riskTier,
    holders: normalized.slice(0, 15),
  };
}

export function computeNarrativeRotation(categories, trackedIds = TRACKED_NARRATIVE_IDS, options = {}) {
  const nowMs = options.nowMs || Date.now();
  const list = Array.isArray(categories) ? categories : [];
  const trackedSet = new Set(trackedIds);

  const filtered = list.filter((c) => {
    if (!c || typeof c !== "object") return false;
    if (!trackedSet.has(c.id)) return false;
    if (c.market_cap === null || c.market_cap === undefined) return false;
    const mcap = Number(c.market_cap);
    return Number.isFinite(mcap) && mcap > 0;
  });

  const totalTrackedMcapUsd = round2(filtered.reduce((acc, c) => acc + Number(c.market_cap), 0));
  const totalTrackedVolume24hUsd = round2(filtered.reduce((acc, c) => acc + Math.max(0, toNumber(c.volume_24h, 0)), 0));

  const enriched = filtered.map((c) => {
    const marketCapUsd = round2(Number(c.market_cap));
    const volume24hUsd = round2(Math.max(0, toNumber(c.volume_24h, 0)));
    const change24hPct = round2(toNumber(c.market_cap_change_24h, 0));
    const volumeToMcapVelocity = marketCapUsd > 0 ? round2((volume24hUsd / marketCapUsd) * 100) : 0;
    const shareOfTrackedMcapPct = totalTrackedMcapUsd > 0 ? round2((marketCapUsd / totalTrackedMcapUsd) * 100) : 0;
    const momentumScore = round2(change24hPct + Math.min(volumeToMcapVelocity, 100) * 0.25);

    let rotationSignal = "CONSOLIDATING";
    if (change24hPct >= 2 && volumeToMcapVelocity >= 5) rotationSignal = "ROTATION_INFLOW";
    else if (volumeToMcapVelocity >= 15) rotationSignal = "HIGH_VELOCITY";
    else if (change24hPct <= -2) rotationSignal = "ROTATION_OUTFLOW";

    return {
      id: c.id, name: String(c.name || c.id), marketCapUsd, volume24hUsd, change24hPct,
      volumeToMcapVelocity, shareOfTrackedMcapPct, momentumScore, rotationSignal,
      top3Coins: Array.isArray(c.top_3_coins) ? c.top_3_coins.slice(0, 3) : [],
      updatedAt: c.updated_at || null,
    };
  });

  enriched.sort((a, b) => {
    if (b.momentumScore !== a.momentumScore) return b.momentumScore - a.momentumScore;
    if (b.volumeToMcapVelocity !== a.volumeToMcapVelocity) return b.volumeToMcapVelocity - a.volumeToMcapVelocity;
    return b.marketCapUsd - a.marketCapUsd;
  });

  const splitIdx = Math.ceil(enriched.length / 2);
  const leaders = enriched.slice(0, splitIdx);
  const laggards = enriched.slice(splitIdx).reverse();
  const highestVelocity = enriched.length > 0 ? [...enriched].sort((a, b) => b.volumeToMcapVelocity - a.volumeToMcapVelocity)[0] : null;
  const topGainer = enriched.length > 0 ? [...enriched].sort((a, b) => b.change24hPct - a.change24hPct)[0] : null;
  const skippedCount = list.filter((c) => c && trackedSet.has(c.id) && (c.market_cap === null || c.market_cap === undefined || !Number.isFinite(Number(c.market_cap)) || Number(c.market_cap) <= 0)).length;

  return {
    generatedAt: new Date(nowMs).toISOString(),
    trackedCategoryCount: enriched.length,
    skippedNullMcapCount: skippedCount,
    totalTrackedMcapUsd,
    totalTrackedVolume24hUsd,
    overallVelocityPct: totalTrackedMcapUsd > 0 ? round2((totalTrackedVolume24hUsd / totalTrackedMcapUsd) * 100) : 0,
    narratives: enriched, leaders, laggards, highestVelocity, topGainer,
    attribution: COINGECKO_ATTRIBUTION,
    attributionUrl: COINGECKO_API_URL,
  };
}

export function generateWeeklyDataStory(survival, narratives, trending, options = {}) {
  const generatedAt = options.generatedAt || survival?.generatedAt || narratives?.generatedAt || new Date().toISOString();
  const dateLabel = generatedAt.slice(0, 10);
  const c0 = survival?.cohorts?.["0-24h"];
  const c1 = survival?.cohorts?.["1-7d"];
  const c7 = survival?.cohorts?.["7-30d"];
  const c30 = survival?.cohorts?.["30d+"];
  const cliff = survival?.graduationCliff || {};
  const topLeader = narratives?.leaders?.[0] || null;
  const topLaggard = narratives?.laggards?.[0] || null;
  const highVel = narratives?.highestVelocity || null;
  const trendingList = Array.isArray(trending) ? trending.map((p) => normalizePool(p)).filter(Boolean) : [];
  const topPool = trendingList[0] || null;
  const headline = survival?.headlineInsight?.title || `Solana Long-Tail Survival & Narrative Rotation Readout (${dateLabel})`;

  const cohortRowsMd = COHORT_ORDER.map((key) => {
    const c = survival?.cohorts?.[key];
    if (!c) return `| ${key} | 0 | — | — | — | — | — |`;
    const s50 = c.survivalByThreshold?.["50000"]?.survivalRatePct ?? 0;
    const s250 = c.survivalByThreshold?.["250000"]?.survivalRatePct ?? 0;
    return `| **${key}** | ${c.sampleSize} | ${formatUsd(c.medianReserveUsd)} | ${s50.toFixed(1)}% | ${s250.toFixed(1)}% | ${c.pumpswapSharePct.toFixed(1)}% | ${formatUsd(c.totalVolume24hUsd)} |`;
  }).join("\n");

  const narrativeRowsMd = (narratives?.narratives || [])
    .map((n) => `| **${n.name}** | ${formatUsd(n.marketCapUsd)} | ${formatPct(n.change24hPct)} | ${formatUsd(n.volume24hUsd)} | ${n.volumeToMcapVelocity.toFixed(2)}% | ${n.rotationSignal.replace("_", " ")} |`)
    .join("\n");

  const trendingLinesMd = trendingList
    .slice(0, 5)
    .map((p, i) => `${i + 1}. **${p.name}** (${p.dexCategory}) — Price: ${formatPrice(p.priceUsd)} (${formatPct(p.priceChange24h)}), Liquidity: ${formatUsd(p.reserveUsd)}, 24h Vol: ${formatUsd(p.volume24h)}`)
    .join("\n");

  const provenance = [
    "GET /onchain/pools/megafilter (4 Solana age cohorts: 0-24h, 1-7d, 7-30d, 30d+)",
    "GET /coins/categories?order=market_cap_desc",
    "GET /onchain/networks/solana/trending_pools?page=1&include=dex,base_token",
    "Solana Mainnet JSON-RPC (getEpochInfo, getAccountInfo)",
  ];

  const markdownBrief = [
    `# ${headline}`, "",
    `> **Published:** ${generatedAt} | **Attribution:** [${COINGECKO_ATTRIBUTION}](${COINGECKO_API_URL})`, "",
    "## 1. The Launchpad Graduation Cliff (Live Cohort Telemetry)", "",
    c0 && c30 ? `Across **${survival.summary.totalPoolsAnalyzed} active Solana pools** generating **${formatUsd(survival.summary.totalCohortVolume24hUsd)}** in combined 24h volume, liquidity stratifies sharply with pool age:` : "Live Solana cohort telemetry across age bands:", "",
    c0 && c30 ? `- **Median Liquidity Expansion:** \`0–24h\` launches hold a median reserve of **${formatUsd(c0.medianReserveUsd)}**, compared to **${formatUsd(c30.medianReserveUsd)}** among \`30d+\` survivors (${cliff.medianReserveMultiple > 0 ? `${cliff.medianReserveMultiple}x` : "live"} stratification).` : "- Cohort sample pending upstream sync.",
    c0 && c30 ? `- **Venue Migration:** PumpSwap represents **${c0.pumpswapSharePct.toFixed(1)}%** of top-volume \`0–24h\` pools, dropping to **${c30.pumpswapSharePct.toFixed(1)}%** among \`30d+\` pools as surviving liquidity consolidates onto mature AMMs (**${c30.matureAmmSharePct.toFixed(1)}%** across Raydium, Meteora, and Orca).` : "",
    c1 && c7 ? `- **Mid-Curve Filter:** \`1–7d\` pools hold **${formatUsd(c1.medianReserveUsd)}** median liquidity (buy/sell ratio **${c1.buySellRatio}x**), while \`7–30d\` pools hold **${formatUsd(c7.medianReserveUsd)}** (buy/sell ratio **${c7.buySellRatio}x**).` : "", "",
    "| Age Cohort | Sample | Median Reserve | >= $50K Liq | >= $250K Liq | PumpSwap Share | 24h Volume |",
    "| :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
    cohortRowsMd, "",
    "## 2. Solana & Long-Tail Narrative Rotation", "",
    topLeader ? `- **Momentum Leader:** **${topLeader.name}** (${formatPct(topLeader.change24hPct)} 24h, **${topLeader.volumeToMcapVelocity.toFixed(2)}%** vol/mcap velocity, ${formatUsd(topLeader.marketCapUsd)} mcap).` : "- Narrative market cap data unavailable in current snapshot.",
    highVel ? `- **Highest Capital Turnover:** **${highVel.name}** turning over **${highVel.volumeToMcapVelocity.toFixed(2)}%** of its market cap in 24h (${formatUsd(highVel.volume24hUsd)} volume).` : "",
    topLaggard && topLaggard.id !== topLeader?.id ? `- **Relative Laggard:** **${topLaggard.name}** (${formatPct(topLaggard.change24hPct)} 24h, ${topLaggard.volumeToMcapVelocity.toFixed(2)}% velocity).` : "", "",
    "| Narrative | Market Cap | 24h Change | 24h Volume | Vol/MCap Velocity | Signal |",
    "| :--- | ---: | ---: | ---: | ---: | :--- |",
    narrativeRowsMd || "| — | — | — | — | — | — |", "",
    "## 3. Live Trending Solana Pools", "",
    trendingLinesMd || "_No trending pool entries in current snapshot._", "",
    "---",
    `**Data Provenance (${generatedAt}):** ${provenance.join(" · ")}.`,
    `*${COINGECKO_ATTRIBUTION} (${COINGECKO_API_URL}).*`,
  ].filter((line) => line !== "").join("\n");

  const xThread = [
    `1/5 ${headline}\n\nLive cohort audit across ${survival?.summary?.totalPoolsAnalyzed ?? 0} active Solana pools (${formatUsd(survival?.summary?.totalCohortVolume24hUsd ?? 0)} 24h vol) as of ${dateLabel}.\n\nData: CoinGecko API`,
    c0 && c30 ? `2/5 The Launchpad Graduation Cliff:\n• 0–24h median pool reserve: ${formatUsd(c0.medianReserveUsd)} (${c0.pumpswapSharePct.toFixed(1)}% PumpSwap)\n• 30d+ survivor median reserve: ${formatUsd(c30.medianReserveUsd)} (${c30.matureAmmSharePct.toFixed(1)}% Raydium/Meteora/Orca)\n• Liquidity bar >= $50K pass rate: ${c0.survivalByThreshold?.["50000"]?.survivalRatePct ?? 0}% -> ${c30.survivalByThreshold?.["50000"]?.survivalRatePct ?? 0}%` : `2/5 Live Solana pool cohort stratification tracked via CoinGecko Analyst megafilter (${dateLabel}).`,
    topLeader ? `3/5 Solana & Long-Tail Narrative Rotation:\n• Leader: ${topLeader.name} (${formatPct(topLeader.change24hPct)} 24h | ${topLeader.volumeToMcapVelocity.toFixed(2)}% vol/mcap)\n• Fastest Turnover: ${highVel ? `${highVel.name} (${highVel.volumeToMcapVelocity.toFixed(2)}%)` : "—"}\n• Laggard: ${topLaggard ? `${topLaggard.name} (${formatPct(topLaggard.change24hPct)})` : "—"}` : `3/5 Tracking ${narratives?.trackedCategoryCount ?? 0} Solana & long-tail narrative categories (${formatUsd(narratives?.totalTrackedMcapUsd ?? 0)} combined mcap).`,
    topPool ? `4/5 Top Trending Solana Pool Right Now:\n${topPool.name} on ${topPool.dexCategory}\n• Price: ${formatPrice(topPool.priceUsd)} (${formatPct(topPool.priceChange24h)} 24h)\n• Liquidity: ${formatUsd(topPool.reserveUsd)}\n• 24h Vol: ${formatUsd(topPool.volume24h)} (${topPool.buySellRatio}x buy/sell)` : "4/5 Inspect any Solana pool's live OHLCV, non-LP whale HHI & Solana RPC mint/freeze authority in SolSurvive.",
    `5/5 Explore the live interactive cohort study & generate embeddable live SVG/iframe charts for your newsletter or thread:\nhttps://solsurvive-coingecko.yeqingzhu1971.workers.dev\n\n${COINGECKO_ATTRIBUTION} (coingecko.com/en/api)`,
  ];

  return { headline, generatedAt, markdownBrief, xThread, provenance, attribution: COINGECKO_ATTRIBUTION, attributionUrl: COINGECKO_API_URL };
}

export function renderEmbedSvgCard(forensics) {
  const pool = forensics?.pool || {};
  const holders = forensics?.holderConcentration || {};
  const rpc = forensics?.solanaRpc || {};
  const rawOhlcv = Array.isArray(forensics?.ohlcv) ? forensics.ohlcv : [];
  const generatedAt = forensics?.generatedAt || new Date().toISOString();

  const candles = [...rawOhlcv]
    .filter((c) => Array.isArray(c) && c.length >= 6)
    .map((c) => ({ ts: toNumber(c[0], 0), o: toNumber(c[1], 0), h: toNumber(c[2], 0), l: toNumber(c[3], 0), c: toNumber(c[4], 0), v: Math.max(0, toNumber(c[5], 0)) }))
    .filter((c) => c.h > 0 && c.l > 0)
    .sort((a, b) => a.ts - b.ts)
    .slice(-24);

  const name = escapeXml(pool.name || pool.symbol || "Solana Pool");
  const dex = escapeXml(String(pool.dexCategory || pool.dexRaw || "solana").toUpperCase());
  const priceStr = escapeXml(formatPrice(pool.priceUsd || (candles.at(-1)?.c ?? 0)));
  const change24h = toNumber(pool.priceChange24h, 0);
  const changeStr = escapeXml(formatPct(change24h));
  const changeColor = change24h >= 0 ? "#14f195" : "#ff5c7c";
  const reserveStr = escapeXml(formatUsd(pool.reserveUsd));
  const volStr = escapeXml(formatUsd(pool.volume24h));
  const fdvStr = escapeXml(formatUsd(pool.fdvUsd));
  const nonLpPct = toNumber(holders.nonLpTop10Pct, 0);
  const hhiVal = toNumber(holders.hhi, 0);
  const riskTier = String(holders.riskTier || "UNAVAILABLE");
  const riskColorMap = { DISTRIBUTED: "#14f195", MODERATE: "#00d4ff", CONCENTRATED: "#f5a623", CRITICAL_WHALE: "#ff5c7c", UNAVAILABLE: "#8fa3bf" };
  const riskColor = riskColorMap[riskTier] || "#8fa3bf";

  const mintRevoked = rpc.mintAuthorityRevoked === true;
  const freezeRevoked = rpc.freezeAuthorityRevoked === true;
  const rpcAvailable = rpc.status === "ok";
  const mintBadgeText = rpcAvailable ? (mintRevoked ? "MINT REVOKED" : "MINT ACTIVE") : "MINT N/A";
  const mintBadgeColor = rpcAvailable ? (mintRevoked ? "#14f195" : "#ff5c7c") : "#8fa3bf";
  const freezeBadgeText = rpcAvailable ? (freezeRevoked ? "FREEZE REVOKED" : "FREEZE ACTIVE") : "FREEZE N/A";
  const freezeBadgeColor = rpcAvailable ? (freezeRevoked ? "#14f195" : "#ff5c7c") : "#8fa3bf";

  const chartX = 24, chartY = 92, chartW = 420, chartH = 156;
  const priceTop = 100, priceBottom = 210, volTop = 216, volBottom = 244;
  let candleMarkup = "", axisMarkup = "";

  if (candles.length > 0) {
    let minLow = Infinity, maxHigh = -Infinity, maxVol = 0;
    for (const c of candles) {
      if (c.l < minLow) minLow = c.l;
      if (c.h > maxHigh) maxHigh = c.h;
      if (c.v > maxVol) maxVol = c.v;
    }
    const priceSpan = maxHigh > minLow ? maxHigh - minLow : Math.max(maxHigh * 0.05, 1e-9);
    const yForPrice = (p) => round2(priceBottom - ((p - minLow) / priceSpan) * (priceBottom - priceTop));
    const midPrice = minLow + priceSpan / 2;
    axisMarkup = `
      <line x1="${chartX}" y1="${priceTop}" x2="${chartX + chartW}" y2="${priceTop}" stroke="#1d293e" stroke-dasharray="3,3" stroke-width="1"/>
      <line x1="${chartX}" y1="${round2((priceTop + priceBottom) / 2)}" x2="${chartX + chartW}" y2="${round2((priceTop + priceBottom) / 2)}" stroke="#1d293e" stroke-dasharray="3,3" stroke-width="1"/>
      <line x1="${chartX}" y1="${priceBottom}" x2="${chartX + chartW}" y2="${priceBottom}" stroke="#1d293e" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${chartX + chartW - 4}" y="${priceTop - 4}" text-anchor="end" fill="#7c93b5" font-size="9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXml(formatPrice(maxHigh))}</text>
      <text x="${chartX + chartW - 4}" y="${round2((priceTop + priceBottom) / 2) - 4}" text-anchor="end" fill="#7c93b5" font-size="9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXml(formatPrice(midPrice))}</text>
      <text x="${chartX + chartW - 4}" y="${priceBottom - 3}" text-anchor="end" fill="#7c93b5" font-size="9" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXml(formatPrice(minLow))}</text>
    `;
    const slotW = (chartW - 16) / candles.length;
    const bodyW = Math.max(4, Math.min(12, Math.floor(slotW * 0.62)));
    const linePts = [];
    candleMarkup = candles.map((c, idx) => {
      const cx = round2(chartX + 8 + idx * slotW + slotW / 2);
      const yHigh = yForPrice(c.h), yLow = yForPrice(c.l), yOpen = yForPrice(c.o), yClose = yForPrice(c.c);
      const isUp = c.c >= c.o;
      const fill = isUp ? "#14f195" : "#ff5c7c";
      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      linePts.push(`${cx},${yClose}`);
      const volH = maxVol > 0 ? Math.max(1, round2((c.v / maxVol) * (volBottom - volTop))) : 1;
      const volY = round2(volBottom - volH);
      return `<line x1="${cx}" y1="${yHigh}" x2="${cx}" y2="${yLow}" stroke="${fill}" stroke-width="1.2"/><rect x="${round2(cx - bodyW / 2)}" y="${round2(bodyTop)}" width="${bodyW}" height="${round2(bodyH)}" rx="1" fill="${fill}" opacity="0.92"/><rect x="${round2(cx - bodyW / 2)}" y="${volY}" width="${bodyW}" height="${volH}" fill="${fill}" opacity="0.28"/>`;
    }).join("");
    candleMarkup = `<polyline fill="none" stroke="#00d4ff" stroke-opacity="0.35" stroke-width="1.2" points="${linePts.join(" ")}"/>` + candleMarkup;
  } else {
    candleMarkup = `<text x="${chartX + chartW / 2}" y="${chartY + chartH / 2}" text-anchor="middle" fill="#7c93b5" font-size="12" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">24H OHLCV candles unavailable for this pool</text>`;
  }

  const utcShort = escapeXml(generatedAt.replace("T", " ").slice(0, 16) + " UTC");
  const mintShort = escapeXml(shortenAddress(pool.mint || rpc.mint || "", 5, 4));
  const poolShort = escapeXml(shortenAddress(pool.address || "", 5, 4));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="390" viewBox="0 0 680 390" role="img" aria-label="SolSurvive live forensics chart for ${name}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b111c"/><stop offset="100%" stop-color="#0f1829"/></linearGradient>
    <linearGradient id="accentBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#14f195"/><stop offset="55%" stop-color="#00d4ff"/><stop offset="100%" stop-color="#9945ff"/></linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="679" height="389" rx="12" fill="url(#bgGrad)" stroke="#23324c"/>
  <rect x="1" y="1" width="678" height="4" rx="2" fill="url(#accentBar)"/>
  <text x="24" y="34" fill="#14f195" font-size="10" font-weight="700" letter-spacing="1.4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">SOLSURVIVE • LIVE ONCHAIN FORENSICS</text>
  <rect x="556" y="18" width="100" height="20" rx="10" fill="#162238" stroke="#283b5c"/>
  <text x="606" y="31" text-anchor="middle" fill="#a8bede" font-size="10" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${dex}</text>
  <text x="24" y="64" fill="#f4f1ea" font-size="22" font-weight="700" font-family="Georgia, 'Times New Roman', serif">${name}</text>
  <text x="24" y="81" fill="#7c93b5" font-size="11" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">Pool ${poolShort} · Mint ${mintShort}</text>
  <text x="656" y="60" text-anchor="end" fill="#f4f1ea" font-size="22" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${priceStr}</text>
  <text x="656" y="79" text-anchor="end" fill="${changeColor}" font-size="12" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">24H ${changeStr}</text>
  <rect x="${chartX}" y="${chartY}" width="${chartW}" height="${chartH}" rx="8" fill="#080d16" stroke="#1b283f"/>
  <text x="${chartX + 10}" y="${chartY + 15}" fill="#7c93b5" font-size="9" font-weight="600" letter-spacing="0.8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">24H HOURLY OHLCV + VOLUME</text>
  ${axisMarkup}${candleMarkup}
  <rect x="458" y="92" width="198" height="156" rx="8" fill="#0c1423" stroke="#1b283f"/>
  <text x="470" y="111" fill="#8fa3bf" font-size="9" font-weight="700" letter-spacing="1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">NON-LP WHALE RISK</text>
  <rect x="470" y="119" width="174" height="22" rx="4" fill="#131f33" stroke="${riskColor}" stroke-opacity="0.65"/>
  <text x="557" y="134" text-anchor="middle" fill="${riskColor}" font-size="10.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXml(riskTier.replace("_", " "))}</text>
  <text x="470" y="160" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">Non-LP Top-10 Share</text>
  <text x="644" y="160" text-anchor="end" fill="#f4f1ea" font-size="11" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${nonLpPct.toFixed(1)}%</text>
  <text x="470" y="179" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">Concentration HHI</text>
  <text x="644" y="179" text-anchor="end" fill="#f4f1ea" font-size="11" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${Math.round(hhiVal).toLocaleString("en-US")}</text>
  <text x="470" y="198" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">LP / Pool Held</text>
  <text x="644" y="198" text-anchor="end" fill="#00d4ff" font-size="11" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${toNumber(holders.lpPct, 0).toFixed(1)}%</text>
  <rect x="470" y="212" width="84" height="24" rx="4" fill="#080d16" stroke="${mintBadgeColor}" stroke-opacity="0.6"/>
  <text x="512" y="228" text-anchor="middle" fill="${mintBadgeColor}" font-size="8.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${mintBadgeText}</text>
  <rect x="560" y="212" width="84" height="24" rx="4" fill="#080d16" stroke="${freezeBadgeColor}" stroke-opacity="0.6"/>
  <text x="602" y="228" text-anchor="middle" fill="${freezeBadgeColor}" font-size="8.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${freezeBadgeText}</text>
  <rect x="24" y="262" width="202" height="58" rx="8" fill="#0c1423" stroke="#1b283f"/>
  <text x="36" y="282" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">Pool Liquidity Reserve</text>
  <text x="36" y="307" fill="#f4f1ea" font-size="17" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${reserveStr}</text>
  <rect x="239" y="262" width="202" height="58" rx="8" fill="#0c1423" stroke="#1b283f"/>
  <text x="251" y="282" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">24h Trading Volume</text>
  <text x="251" y="307" fill="#00d4ff" font-size="17" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${volStr}</text>
  <rect x="454" y="262" width="202" height="58" rx="8" fill="#0c1423" stroke="#1b283f"/>
  <text x="466" y="282" fill="#7c93b5" font-size="10" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">Fully Diluted Valuation</text>
  <text x="466" y="307" fill="#f4f1ea" font-size="17" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${fdvStr}</text>
  <line x1="24" y1="340" x2="656" y2="340" stroke="#1b283f"/>
  <text x="24" y="364" fill="#9fb3cf" font-size="10.5" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">${escapeXml(COINGECKO_ATTRIBUTION)} · Live Solana Mainnet RPC</text>
  <text x="656" y="364" text-anchor="end" fill="#6d84a6" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${utcShort}</text>
</svg>`;
}
