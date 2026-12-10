import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  COINGECKO_ATTRIBUTION,
  COINGECKO_API_URL,
  bucketPoolsByAge,
  computeCohortSurvival,
  computeHolderConcentration,
  computeNarrativeRotation,
  escapeXml,
  generateWeeklyDataStory,
  isValidSolanaAddress,
  renderEmbedSvgCard,
} from "../src/analytics.js";
import { renderEmbedHtml, renderHomeHtml } from "../src/ui.js";
import worker from "../src/worker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function makeRawPool({
  address,
  name,
  dex,
  mint,
  reserve,
  vol24h,
  price = "0.025",
  fdv = "2500000",
  chg24h = "12.5",
  buys = 120,
  sells = 80,
  createdAt = "2026-12-10T01:00:00Z",
}) {
  return {
    id: `solana_${address}`,
    type: "pool",
    attributes: {
      address,
      name,
      pool_created_at: createdAt,
      base_token_price_usd: String(price),
      fdv_usd: String(fdv),
      market_cap_usd: String(fdv),
      reserve_in_usd: String(reserve),
      price_change_percentage: { h24: String(chg24h) },
      volume_usd: { h24: String(vol24h) },
      transactions: { h24: { buys, sells } },
    },
    relationships: {
      dex: { data: { id: dex, type: "dex" } },
      base_token: { data: { id: `solana_${mint}`, type: "token" } },
    },
  };
}

const SAMPLE_COHORT_MAP = {
  "0-24h": [
    makeRawPool({
      address: "PoolFresh1111111111111111111111111111111111",
      name: "FRESH1 / SOL",
      dex: "pumpswap",
      mint: "MintFresh1111111111111111111111111111111111",
      reserve: 8000,
      vol24h: 120000,
      buys: 200,
      sells: 100,
    }),
    makeRawPool({
      address: "PoolFresh2222222222222222222222222222222222",
      name: "FRESH2 / SOL",
      dex: "pumpswap",
      mint: "MintFresh2222222222222222222222222222222222",
      reserve: 20000,
      vol24h: 250000,
      buys: 300,
      sells: 150,
    }),
    makeRawPool({
      address: "PoolFresh3333333333333333333333333333333333",
      name: "FRESH3 / SOL",
      dex: "pumpswap",
      mint: "MintFresh3333333333333333333333333333333333",
      reserve: 60000,
      vol24h: 400000,
      buys: 150,
      sells: 150,
    }),
    makeRawPool({
      address: "PoolFresh4444444444444444444444444444444444",
      name: "FRESH4 / SOL",
      dex: "raydium",
      mint: "MintFresh4444444444444444444444444444444444",
      reserve: 300000,
      vol24h: 600000,
      buys: 500,
      sells: 200,
    }),
  ],
  "1-7d": [
    makeRawPool({
      address: "PoolWeek11111111111111111111111111111111111",
      name: "WEEK1 / SOL",
      dex: "pumpswap",
      mint: "MintWeek11111111111111111111111111111111111",
      reserve: 45000,
      vol24h: 350000,
    }),
    makeRawPool({
      address: "PoolWeek22222222222222222222222222222222222",
      name: "WEEK2 / SOL",
      dex: "meteora",
      mint: "MintWeek22222222222222222222222222222222222",
      reserve: 120000,
      vol24h: 850000,
    }),
  ],
  "7-30d": [
    makeRawPool({
      address: "PoolMon111111111111111111111111111111111111",
      name: "MON1 / SOL",
      dex: "raydium-clmm",
      mint: "MintMon111111111111111111111111111111111111",
      reserve: 280000,
      vol24h: 1200000,
    }),
    makeRawPool({
      address: "PoolMon222222222222222222222222222222222222",
      name: "MON2 / SOL",
      dex: "orca",
      mint: "MintMon222222222222222222222222222222222222",
      reserve: 40000,
      vol24h: 150000,
    }),
  ],
  "30d+": [
    makeRawPool({
      address: "PoolMat111111111111111111111111111111111111",
      name: "MAT1 / USDC",
      dex: "raydium-clmm",
      mint: "MintMat111111111111111111111111111111111111",
      reserve: 800000,
      vol24h: 4500000,
    }),
    makeRawPool({
      address: "PoolMat222222222222222222222222222222222222",
      name: "MAT2 / SOL",
      dex: "meteora",
      mint: "MintMat222222222222222222222222222222222222",
      reserve: 400000,
      vol24h: 2100000,
    }),
    makeRawPool({
      address: "PoolMat333333333333333333333333333333333333",
      name: "MAT3 / SOL",
      dex: "orca",
      mint: "MintMat333333333333333333333333333333333333",
      reserve: 260000,
      vol24h: 900000,
    }),
    makeRawPool({
      address: "PoolMat444444444444444444444444444444444444",
      name: "MAT4 / SOL",
      dex: "pumpswap",
      mint: "MintMat444444444444444444444444444444444444",
      reserve: 180000,
      vol24h: 500000,
    }),
  ],
};

test("1. computeCohortSurvival calculates exact survival rates, medians, buy/sell ratios, and monotonic Kaplan-Meier series", () => {
  const result = computeCohortSurvival(SAMPLE_COHORT_MAP, [10000, 50000, 250000], {
    nowMs: Date.parse("2026-12-10T08:00:00Z"),
  });

  // 0-24h reserves: [8000, 20000, 60000, 300000] -> median = 40000
  const fresh = result.cohorts["0-24h"];
  assert.equal(fresh.sampleSize, 4);
  assert.equal(fresh.medianReserveUsd, 40000);
  assert.equal(fresh.totalVolume24hUsd, 1370000);
  assert.equal(fresh.survivalByThreshold["10000"].survivalRatePct, 75);
  assert.equal(fresh.survivalByThreshold["50000"].survivalRatePct, 50);
  assert.equal(fresh.survivalByThreshold["250000"].survivalRatePct, 25);

  // buys = 200+300+150+500 = 1150, sells = 100+150+150+200 = 600 -> 1.92
  assert.equal(fresh.totalBuys24h, 1150);
  assert.equal(fresh.totalSells24h, 600);
  assert.equal(fresh.buySellRatio, 1.92);

  // Stripped "solana_" prefix on SPL mint address
  assert.equal(fresh.topPools[0].mint, "MintFresh4444444444444444444444444444444444");

  // Kaplan-Meier cumulative survival must be strictly non-increasing across age bands
  const km50 = result.kaplanMeier["50000"];
  assert.equal(km50.length, 4);
  // Pass probs at $50K: 0-24h = 2/4 (0.5), 1-7d = 1/2 (0.5), 7-30d = 1/2 (0.5), 30d+ = 4/4 (1.0)
  // Cumulative: 50%, 25%, 12.5%, 12.5%
  assert.equal(km50[0].kmCumulativeSurvivalPct, 50);
  assert.equal(km50[1].kmCumulativeSurvivalPct, 25);
  assert.equal(km50[2].kmCumulativeSurvivalPct, 12.5);
  assert.equal(km50[3].kmCumulativeSurvivalPct, 12.5);
  for (let i = 1; i < km50.length; i++) {
    assert.ok(km50[i].kmCumulativeSurvivalPct <= km50[i - 1].kmCumulativeSurvivalPct);
  }
});

test("2. computeCohortSurvival quantifies DEX graduation cliff shift from PumpSwap to mature AMMs", () => {
  const result = computeCohortSurvival(SAMPLE_COHORT_MAP);
  const cliff = result.graduationCliff;

  // 0-24h: 3/4 pumpswap (75%), 1/4 raydium (25% mature)
  // 30d+: 1/4 pumpswap (25%), 3/4 mature (raydium-clmm + meteora + orca = 75%)
  assert.equal(cliff.pumpswapShare0_24hPct, 75);
  assert.equal(cliff.pumpswapShare30dPct, 25);
  assert.equal(cliff.pumpswapShareDeltaPct, -50);
  assert.equal(cliff.matureAmmShare0_24hPct, 25);
  assert.equal(cliff.matureAmmShare30dPct, 75);
  assert.equal(cliff.matureAmmShareDeltaPct, 50);

  // 30d+ reserves: [180k, 260k, 400k, 800k] -> median = 330k; 330k / 40k = 8.25x
  assert.equal(cliff.medianReserve30dUsd, 330000);
  assert.equal(cliff.medianReserveMultiple, 8.25);

  // Verify DEX shares sum to 100% per cohort
  for (const key of result.cohortOrder) {
    const sum = Object.values(result.cohorts[key].dexShare).reduce(
      (acc, d) => acc + d.sharePct,
      0
    );
    assert.equal(Math.round(sum), 100);
  }
});

test("3. computeHolderConcentration separates LP pools from Non-LP EOAs and computes exact HHI & risk tiers", () => {
  const mixedHolders = [
    { rank: 1, address: "RayPool111111111111111111111111111111111111", label: "LP", percentage: "35.0", value: 350000 },
    { rank: 2, address: "MetPool222222222222222222222222222222222222", label: "Meteora DLMM Pool", percentage: "10.0", value: 100000 },
    { rank: 3, address: "WhaleA1111111111111111111111111111111111111", label: "", percentage: "10.0", value: 100000 },
    { rank: 4, address: "WhaleB2222222222222222222222222222222222222", label: "Smart Money", percentage: "6.0", value: 60000 },
    { rank: 5, address: "WhaleC3333333333333333333333333333333333333", label: null, percentage: "4.0", value: 40000 },
  ];

  const conc = computeHolderConcentration(mixedHolders);
  assert.equal(conc.lpPct, 45);
  assert.equal(conc.nonLpTop10Pct, 20);
  assert.equal(conc.totalTop10Pct, 65);
  assert.equal(conc.top1NonLpPct, 10);
  // Non-LP HHI = 10^2 + 6^2 + 4^2 = 100 + 36 + 16 = 152
  assert.equal(conc.hhi, 152);
  assert.equal(conc.riskTier, "MODERATE");

  // Critical whale test (single non-LP holder with 30%)
  const whale = computeHolderConcentration([
    { rank: 1, address: "PumpSwapCurve111111111111111111111111111111", label: "PumpSwap", percentage: 20 },
    { rank: 2, address: "DevWallet1111111111111111111111111111111111", label: "", percentage: 30 },
    { rank: 3, address: "Insider222222222222222222222222222222222222", label: "", percentage: 25 },
  ]);
  assert.equal(whale.lpPct, 20);
  assert.equal(whale.nonLpTop10Pct, 55);
  assert.equal(whale.hhi, 1525);
  assert.equal(whale.riskTier, "CRITICAL_WHALE");

  // Distributed test
  const dist = computeHolderConcentration([
    { rank: 1, address: "OrcaWhirlpool111111111111111111111111111111", label: "Orca Whirlpool", percentage: 40 },
    { rank: 2, address: "User111111111111111111111111111111111111111", label: "", percentage: 2.5 },
    { rank: 3, address: "User222222222222222222222222222222222222222", label: "", percentage: 2.0 },
  ]);
  assert.equal(dist.riskTier, "DISTRIBUTED");

  // Empty test
  assert.equal(computeHolderConcentration([]).riskTier, "UNAVAILABLE");
});

test("4. computeNarrativeRotation filters tracked Solana narratives, skips null market_cap, and sorts by momentum/velocity", () => {
  const categories = [
    { id: "real-world-assets-rwa", name: "Real World Assets (RWA)", market_cap: 50000000000, market_cap_change_24h: 3.5, volume_24h: 2500000000, top_3_coins: ["a", "b", "c"] },
    { id: "ai-agents", name: "AI Agents", market_cap: 5000000000, market_cap_change_24h: 11.2, volume_24h: 1000000000, top_3_coins: ["x"] },
    { id: "solana-meme-coins", name: "Solana Meme", market_cap: 10000000000, market_cap_change_24h: -4.8, volume_24h: 1800000000, top_3_coins: ["m"] },
    { id: "pump-fun", name: "Pump.fun Ecosystem", market_cap: null, market_cap_change_24h: 5.0, volume_24h: 200000000, top_3_coins: [] },
    { id: "token-2022", name: "Token-2022", market_cap: 0, market_cap_change_24h: 0, volume_24h: 0, top_3_coins: [] },
    { id: "unrelated-category", name: "Layer 1 Other", market_cap: 999000000000, market_cap_change_24h: 50, volume_24h: 90000000000 },
  ];

  const rot = computeNarrativeRotation(categories);
  assert.equal(rot.trackedCategoryCount, 3);
  assert.equal(rot.skippedNullMcapCount, 2);
  assert.equal(rot.narratives[0].id, "ai-agents");
  assert.equal(rot.narratives[0].volumeToMcapVelocity, 20); // 1B / 5B * 100
  assert.equal(rot.narratives[0].rotationSignal, "ROTATION_INFLOW");
  assert.equal(rot.highestVelocity.id, "ai-agents");
  assert.equal(rot.laggards[0].id, "solana-meme-coins");
  assert.equal(rot.attribution, COINGECKO_ATTRIBUTION);
});

test("5. generateWeeklyDataStory builds grounded Markdown brief and 5-post X thread with zero NaN/undefined", () => {
  const survival = computeCohortSurvival(SAMPLE_COHORT_MAP, [10000, 50000, 250000], {
    nowMs: Date.parse("2026-12-10T08:00:00Z"),
  });
  const narratives = computeNarrativeRotation([
    { id: "ai-agents", name: "AI Agents", market_cap: 5e9, market_cap_change_24h: 9.4, volume_24h: 1e9 },
    { id: "depin", name: "DePIN", market_cap: 20e9, market_cap_change_24h: -2.1, volume_24h: 8e8 },
  ]);
  const trending = [SAMPLE_COHORT_MAP["30d+"][0]];

  const story = generateWeeklyDataStory(survival, narratives, trending);
  assert.equal(story.xThread.length, 5);
  assert.ok(story.markdownBrief.includes(COINGECKO_ATTRIBUTION));
  assert.ok(story.markdownBrief.includes("AI Agents"));
  assert.ok(story.markdownBrief.includes("MAT1 / USDC"));
  assert.ok(story.markdownBrief.includes("$330.0K"));
  assert.ok(!story.markdownBrief.includes("NaN"));
  assert.ok(!story.markdownBrief.includes("undefined"));
  for (const post of story.xThread) {
    assert.ok(!post.includes("NaN"));
    assert.ok(!post.includes("undefined"));
  }
});

test("6. renderEmbedSvgCard produces valid XML-escaped SVG with candlesticks, HHI, Solana badges & CoinGecko attribution", () => {
  const svg = renderEmbedSvgCard({
    generatedAt: "2026-12-10T08:30:00Z",
    pool: {
      name: 'BONK & <SOL> "Test"',
      address: "PoolMat111111111111111111111111111111111111",
      mint: "MintMat111111111111111111111111111111111111",
      dexCategory: "raydium-clmm",
      priceUsd: 0.0000321,
      priceChange24h: 14.25,
      reserveUsd: 1250000,
      volume24h: 4800000,
      fdvUsd: 2400000000,
    },
    ohlcv: [
      [1733814000, 0.00003, 0.000033, 0.000029, 0.000032, 150000],
      [1733817600, 0.000032, 0.000035, 0.000031, 0.000034, 220000],
      [1733821200, 0.000034, 0.0000345, 0.0000315, 0.0000321, 180000],
    ],
    holderConcentration: {
      nonLpTop10Pct: 18.4,
      lpPct: 24.5,
      hhi: 312,
      riskTier: "MODERATE",
    },
    solanaRpc: {
      status: "ok",
      mintAuthorityRevoked: true,
      freezeAuthorityRevoked: true,
    },
  });

  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.endsWith("</svg>"));
  assert.ok(svg.includes("BONK &amp; &lt;SOL&gt; &quot;Test&quot;"));
  assert.ok(!svg.includes("<SOL>"));
  assert.ok(svg.includes("MINT REVOKED"));
  assert.ok(svg.includes("FREEZE REVOKED"));
  assert.ok(svg.includes("18.4%"));
  assert.ok(svg.includes("312"));
  assert.ok(svg.includes(escapeXml(COINGECKO_ATTRIBUTION)));
  // Ensure no bare unescaped ampersands break SVG XML parsing
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(svg), "SVG must be valid XML without bare &");
  assert.ok(svg.includes("<polyline"));
});

test("7. renderHomeHtml & renderEmbedHtml have zero external CDN scripts, valid client JS syntax, and CoinGecko attribution", () => {
  const html = renderHomeHtml({ mode: "coingecko-analyst" });
  assert.ok(html.includes(escapeXml(COINGECKO_ATTRIBUTION)));
  assert.ok(html.includes(COINGECKO_API_URL));
  assert.ok(!/<script[^>]+src=/i.test(html), "Must not load external CDN scripts");

  // Extract inline script and verify it parses cleanly as valid JS
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], "Expected inline <script> block");
  assert.doesNotThrow(() => new Function(match[1]), "Client-side JS must parse cleanly");

  const embedLight = renderEmbedHtml(
    {
      pool: { name: "JUP / USDC", dexCategory: "orca", priceUsd: 1.12, priceChange24h: 4.5, reserveUsd: 9500000, volume24h: 12000000 },
      holderConcentration: { nonLpTop10Pct: 14.2, lpPct: 30, hhi: 210, riskTier: "DISTRIBUTED" },
      solanaRpc: { status: "ok", mintAuthorityRevoked: true, freezeAuthorityRevoked: true, tokenProgramLabel: "SPL Token" },
      ohlcv: [[1733814000, 1.08, 1.15, 1.05, 1.12, 500000]],
    },
    { theme: "light" }
  );
  assert.ok(embedLight.includes('data-theme="light"'));
  assert.ok(embedLight.includes(escapeXml(COINGECKO_ATTRIBUTION)));
});

test("8. bucketPoolsByAge deduplicates pools and classifies age brackets accurately", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  const pools = [
    makeRawPool({ address: "Dup1111111111111111111111111111111111111111", name: "A/SOL", dex: "pumpswap", mint: "M1", reserve: 15000, vol24h: 10000, createdAt: "2026-12-10T06:00:00Z" }),
    makeRawPool({ address: "Dup1111111111111111111111111111111111111111", name: "A/SOL", dex: "pumpswap", mint: "M1", reserve: 15000, vol24h: 10000, createdAt: "2026-12-10T06:00:00Z" }),
    makeRawPool({ address: "Wek2222222222222222222222222222222222222222", name: "B/SOL", dex: "raydium", mint: "M2", reserve: 65000, vol24h: 40000, createdAt: "2026-12-07T12:00:00Z" }),
    makeRawPool({ address: "Mon3333333333333333333333333333333333333333", name: "C/SOL", dex: "meteora", mint: "M3", reserve: 120000, vol24h: 90000, createdAt: "2026-11-25T12:00:00Z" }),
    makeRawPool({ address: "Old4444444444444444444444444444444444444444", name: "D/SOL", dex: "orca", mint: "M4", reserve: 500000, vol24h: 900000, createdAt: "2026-08-01T12:00:00Z" }),
  ];

  const buckets = bucketPoolsByAge(pools, now);
  assert.equal(buckets["0-24h"].length, 1);
  assert.equal(buckets["1-7d"].length, 1);
  assert.equal(buckets["7-30d"].length, 1);
  assert.equal(buckets["30d+"].length, 1);
});

test("9. Worker /api/health reports mode accurately and NEVER leaks COINGECKO_PRO_API_KEY", async () => {
  const sentinelSecret = "CG-SENTINEL-DO-NOT-EXPOSE-1234567890";
  const resPro = await worker.fetch(
    new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/health"),
    { COINGECKO_PRO_API_KEY: sentinelSecret }
  );
  assert.equal(resPro.status, 200);
  const bodyPro = await resPro.text();
  assert.ok(!bodyPro.includes(sentinelSecret), "API key must NEVER appear in response");
  const jsonPro = JSON.parse(bodyPro);
  assert.equal(jsonPro.status, "ok");
  assert.equal(jsonPro.mode, "coingecko-analyst");
  assert.equal(jsonPro.attribution, COINGECKO_ATTRIBUTION);

  const resPub = await worker.fetch(
    new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/health"),
    {}
  );
  const jsonPub = await resPub.json();
  assert.equal(jsonPub.mode, "public-fallback");
});

test("10. Worker /api/survival, /api/narratives, /api/forensics, /embed & /embed.svg execute end-to-end with mocked CoinGecko Analyst + Solana RPC", async () => {
  const sentinelSecret = "CG-MOCK-ANALYST-KEY-NEVER-LEAK-98765";
  const origFetch = globalThis.fetch;
  const seenProHeaders = [];

  const samplePoolAddr = "7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm";
  const sampleMintAddr = "So11111111111111111111111111111111111111112";

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const headers = init.headers || {};

    if (u.startsWith("https://pro-api.coingecko.com/api/v3")) {
      seenProHeaders.push(headers["x-cg-pro-api-key"]);
      if (u.includes("/onchain/pools/megafilter")) {
        let list = SAMPLE_COHORT_MAP["0-24h"];
        if (u.includes("pool_created_hour_min=24&pool_created_hour_max=168")) list = SAMPLE_COHORT_MAP["1-7d"];
        else if (u.includes("pool_created_hour_min=168")) list = SAMPLE_COHORT_MAP["7-30d"];
        else if (u.includes("pool_created_hour_min=720")) list = SAMPLE_COHORT_MAP["30d+"];
        return new Response(JSON.stringify({ data: list }), { status: 200 });
      }
      if (u.includes("/coins/categories")) {
        return new Response(
          JSON.stringify([
            { id: "ai-agents", name: "AI Agents", market_cap: 6e9, market_cap_change_24h: 8.5, volume_24h: 9e8 },
            { id: "real-world-assets-rwa", name: "RWA", market_cap: 40e9, market_cap_change_24h: 2.1, volume_24h: 2e9 },
            { id: "pump-fun", name: "Pump.fun", market_cap: null, market_cap_change_24h: 1.0, volume_24h: 1e8 },
          ]),
          { status: 200 }
        );
      }
      if (u.includes("/trending_pools")) {
        return new Response(
          JSON.stringify({
            data: [
              makeRawPool({
                address: samplePoolAddr,
                name: "SOL / USDC",
                dex: "raydium-clmm",
                mint: sampleMintAddr,
                reserve: 5500000,
                vol24h: 22000000,
                price: "198.42",
                chg24h: "4.12",
              }),
            ],
          }),
          { status: 200 }
        );
      }
      if (u.includes(`/pools/${samplePoolAddr}/ohlcv/hour`)) {
        return new Response(
          JSON.stringify({
            data: {
              attributes: {
                ohlcv_list: [
                  [1733821200, 195.0, 200.0, 194.5, 198.42, 1200000],
                  [1733817600, 192.0, 196.0, 191.0, 195.0, 950000],
                ],
              },
            },
          }),
          { status: 200 }
        );
      }
      if (u.includes(`/pools/${samplePoolAddr}`)) {
        return new Response(
          JSON.stringify({
            data: makeRawPool({
              address: samplePoolAddr,
              name: "SOL / USDC",
              dex: "raydium-clmm",
              mint: sampleMintAddr,
              reserve: 5500000,
              vol24h: 22000000,
              price: "198.42",
              chg24h: "4.12",
            }),
          }),
          { status: 200 }
        );
      }
      if (u.includes(`/tokens/${sampleMintAddr}/top_holders`)) {
        return new Response(
          JSON.stringify({
            data: {
              attributes: {
                last_updated_at: "2026-12-10T08:25:00Z",
                holders: [
                  { rank: 1, address: "LP1111111111111111111111111111111111111111", label: "LP", percentage: 22.5, value: 1200000 },
                  { rank: 2, address: "EOA111111111111111111111111111111111111111", label: "", percentage: 8.0, value: 420000 },
                  { rank: 3, address: "EOA222222222222222222222222222222222222222", label: "", percentage: 4.5, value: 240000 },
                ],
              },
            },
          }),
          { status: 200 }
        );
      }
    }

    if (u.includes("mainnet-beta.solana.com")) {
      const body = JSON.parse(init.body);
      if (body.method === "getEpochInfo") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: { epoch: 742, absoluteSlot: 320540123, slotIndex: 216000, slotsInEpoch: 432000 },
          }),
          { status: 200 }
        );
      }
      if (body.method === "getAccountInfo") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: {
                owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
                data: {
                  parsed: {
                    info: {
                      mintAuthority: null,
                      freezeAuthority: null,
                      decimals: 9,
                      supply: "1000000000000000",
                      isInitialized: true,
                    },
                  },
                },
              },
            },
          }),
          { status: 200 }
        );
      }
    }

    return new Response("Not Found", { status: 404 });
  };

  try {
    const env = { COINGECKO_PRO_API_KEY: sentinelSecret };

    // 1. /api/survival
    const survRes = await worker.fetch(
      new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/survival"),
      env
    );
    assert.equal(survRes.status, 200);
    const survText = await survRes.text();
    assert.ok(!survText.includes(sentinelSecret));
    const surv = JSON.parse(survText);
    assert.equal(surv.dataMode, "coingecko-analyst");
    assert.equal(surv.solanaEpoch.epoch, 742);
    assert.equal(surv.attribution, COINGECKO_ATTRIBUTION);

    // 2. /api/narratives
    const narRes = await worker.fetch(
      new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/narratives"),
      env
    );
    assert.equal(narRes.status, 200);
    const nar = await narRes.json();
    assert.equal(nar.trackedCategoryCount, 2);
    assert.equal(nar.skippedNullMcapCount, 1);
    assert.equal(nar.weeklyStory.xThread.length, 5);

    // 3. /api/forensics
    const forRes = await worker.fetch(
      new Request(
        `https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/forensics?pool=${samplePoolAddr}&mint=${sampleMintAddr}`
      ),
      env
    );
    assert.equal(forRes.status, 200);
    const forensics = await forRes.json();
    assert.equal(forensics.holdersSource, "coingecko-analyst-top-holders");
    assert.equal(forensics.holderConcentration.nonLpTop10Pct, 12.5);
    assert.equal(forensics.holderConcentration.riskTier, "DISTRIBUTED");
    assert.equal(forensics.solanaRpc.mintAuthorityRevoked, true);
    assert.equal(forensics.solanaRpc.freezeAuthorityRevoked, true);
    assert.equal(forensics.solanaRpc.isToken2022, true);

    // 4. /embed (must allow framing: no X-Frame-Options blocking, CSP frame-ancestors *)
    const embedRes = await worker.fetch(
      new Request(
        `https://solsurvive-coingecko.yeqingzhu1971.workers.dev/embed?pool=${samplePoolAddr}&mint=${sampleMintAddr}&theme=dark`
      ),
      env
    );
    assert.equal(embedRes.status, 200);
    assert.equal(embedRes.headers.get("X-Frame-Options"), null);
    assert.equal(embedRes.headers.get("Content-Security-Policy"), "frame-ancestors *");
    const embedHtml = await embedRes.text();
    assert.ok(embedHtml.includes("SOL / USDC"));
    assert.ok(embedHtml.includes(escapeXml(COINGECKO_ATTRIBUTION)));
    assert.ok(!embedHtml.includes(sentinelSecret));

    // 5. /embed.svg
    const svgRes = await worker.fetch(
      new Request(
        `https://solsurvive-coingecko.yeqingzhu1971.workers.dev/embed.svg?pool=${samplePoolAddr}&mint=${sampleMintAddr}`
      ),
      env
    );
    assert.equal(svgRes.status, 200);
    assert.ok(svgRes.headers.get("Content-Type").includes("image/svg+xml"));
    const svgBody = await svgRes.text();
    assert.ok(svgBody.startsWith("<svg "));
    assert.ok(svgBody.includes("MINT REVOKED"));
    assert.ok(svgBody.includes(escapeXml(COINGECKO_ATTRIBUTION)));
    assert.ok(!svgBody.includes(sentinelSecret));

    // 6. Default /api/forensics with no params resolves #1 trending pool automatically
    const defaultForRes = await worker.fetch(
      new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/forensics"),
      env
    );
    assert.equal(defaultForRes.status, 200);
    const defaultFor = await defaultForRes.json();
    assert.equal(defaultFor.pool.address, samplePoolAddr);

    // Confirm Pro header was actually attached to CoinGecko Pro calls
    assert.ok(seenProHeaders.length >= 6);
    assert.ok(seenProHeaders.every((k) => k === sentinelSecret));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("11. Worker gracefully falls back to public GeckoTerminal + Solana RPC when COINGECKO_PRO_API_KEY is unset", async () => {
  const origFetch = globalThis.fetch;
  const samplePoolAddr = "7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm";
  const sampleMintAddr = "So11111111111111111111111111111111111111112";

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    assert.ok(!u.includes("pro-api.coingecko.com"), "Must NOT call pro-api without API key");

    if (u.includes("api.geckoterminal.com")) {
      if (u.includes("/ohlcv/hour")) {
        return new Response(
          JSON.stringify({ data: { attributes: { ohlcv_list: [[1733821200, 1, 2, 0.9, 1.5, 50000]] } } }),
          { status: 200 }
        );
      }
      if (u.includes(`/pools/${samplePoolAddr}`)) {
        return new Response(
          JSON.stringify({
            data: makeRawPool({
              address: samplePoolAddr,
              name: "PUB / SOL",
              dex: "pumpswap",
              mint: sampleMintAddr,
              reserve: 85000,
              vol24h: 450000,
            }),
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          data: [
            makeRawPool({
              address: samplePoolAddr,
              name: "PUB / SOL",
              dex: "pumpswap",
              mint: sampleMintAddr,
              reserve: 85000,
              vol24h: 450000,
              createdAt: new Date(Date.now() - 3600000).toISOString(),
            }),
          ],
        }),
        { status: 200 }
      );
    }

    if (u.includes("mainnet-beta.solana.com")) {
      const body = JSON.parse(init.body);
      if (body.method === "getEpochInfo") {
        return new Response(JSON.stringify({ result: { epoch: 743, absoluteSlot: 320900000, slotIndex: 1000, slotsInEpoch: 432000 } }), { status: 200 });
      }
      if (body.method === "getAccountInfo") {
        return new Response(
          JSON.stringify({
            result: {
              value: {
                owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                data: { parsed: { info: { mintAuthority: null, freezeAuthority: null, decimals: 6, supply: "1000000000000", isInitialized: true } } },
              },
            },
          }),
          { status: 200 }
        );
      }
      if (body.method === "getTokenLargestAccounts") {
        return new Response(
          JSON.stringify({
            result: {
              value: [
                { address: "Acct11111111111111111111111111111111111111", uiAmount: 200000 },
                { address: "Acct22222222222222222222222222222222222222", uiAmount: 100000 },
              ],
            },
          }),
          { status: 200 }
        );
      }
    }

    return new Response("Not Found", { status: 404 });
  };

  try {
    const survRes = await worker.fetch(
      new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/survival"),
      {}
    );
    assert.equal(survRes.status, 200);
    const surv = await survRes.json();
    assert.equal(surv.dataMode, "public-fallback");
    assert.equal(surv.summary.totalPoolsAnalyzed, 1);

    const forRes = await worker.fetch(
      new Request(
        `https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/forensics?pool=${samplePoolAddr}`
      ),
      {}
    );
    assert.equal(forRes.status, 200);
    const f = await forRes.json();
    assert.equal(f.dataMode, "public-fallback");
    assert.equal(f.holdersSource, "solana-rpc-fallback");
    assert.equal(f.holderConcentration.nonLpTop10Pct, 30);
    assert.equal(f.holderConcentration.riskTier, "CONCENTRATED");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("12. Input validation rejects malformed Solana addresses and unsupported HTTP methods safely", async () => {
  assert.equal(isValidSolanaAddress("../etc/passwd"), false);
  assert.equal(isValidSolanaAddress("0x1234567890abcdef"), false);
  assert.equal(isValidSolanaAddress("So11111111111111111111111111111111111111112"), true);

  const badReq = await worker.fetch(
    new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/forensics?pool=../../secret"),
    {}
  );
  assert.equal(badReq.status, 400);

  const postReq = await worker.fetch(
    new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/survival", { method: "POST" }),
    {}
  );
  assert.equal(postReq.status, 405);

  const optReq = await worker.fetch(
    new Request("https://solsurvive-coingecko.yeqingzhu1971.workers.dev/api/survival", { method: "OPTIONS" }),
    {}
  );
  assert.equal(optReq.status, 204);
  assert.equal(optReq.headers.get("Access-Control-Allow-Origin"), "*");
});

test("13. Repository static security audit: zero hardcoded CoinGecko API keys and proper .gitignore", () => {
  const filesToScan = [
    "package.json",
    "wrangler.jsonc",
    ".env.example",
    ".gitignore",
    "README.md",
    "src/analytics.js",
    "src/ui.js",
    "src/worker.js",
  ];

  // CoinGecko Pro/Demo keys match CG-<alphanumeric 16+ chars>
  const realKeyRegex = /CG-[A-Za-z0-9]{16,}/;

  for (const rel of filesToScan) {
    const fullPath = path.join(PROJECT_ROOT, rel);
    const content = fs.readFileSync(fullPath, "utf8");
    assert.ok(
      !realKeyRegex.test(content),
      `Hardcoded CoinGecko API key pattern detected in ${rel}`
    );
  }

  const gitignore = fs.readFileSync(path.join(PROJECT_ROOT, ".gitignore"), "utf8");
  assert.ok(gitignore.includes(".env"));
  assert.ok(gitignore.includes(".dev.vars"));

  const readme = fs.readFileSync(path.join(PROJECT_ROOT, "README.md"), "utf8");
  assert.ok(readme.includes(COINGECKO_ATTRIBUTION));
  assert.ok(readme.includes(COINGECKO_API_URL));
});
