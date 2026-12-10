/**
 * SolSurvive — Cloudflare Worker API, Edge Cache & Editorial Forensics Server
 * Zero external dependencies.
 *
 * Security:
 * - Reads `env.COINGECKO_PRO_API_KEY` solely on the server; NEVER returns or logs it.
 * - Gracefully falls back to public CoinGecko + GeckoTerminal + Solana Mainnet RPC when unset.
 *
 * Attribution:
 * - Market & Onchain Data powered by CoinGecko API (https://www.coingecko.com/en/api)
 */

import {
  COINGECKO_ATTRIBUTION,
  COINGECKO_API_URL,
  bucketPoolsByAge,
  computeCohortSurvival,
  computeHolderConcentration,
  computeNarrativeRotation,
  escapeHtml,
  generateWeeklyDataStory,
  isValidSolanaAddress,
  normalizePool,
  renderEmbedSvgCard,
  round2,
  toNumber,
} from "./analytics.js";
import { renderEmbedHtml, renderHomeHtml } from "./ui.js";

const COINGECKO_PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const COINGECKO_PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const GECKOTERMINAL_PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";
const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const DEFAULT_PUBLIC_BASE_URL = "https://solsurvive-coingecko.yeqingzhu1971.workers.dev";

const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SPL_TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const UPSTREAM_TIMEOUT_MS = 9500;

const COHORT_MEGAFILTER_PATHS = {
  "0-24h":
    "/onchain/pools/megafilter?networks=solana&page=1&sort=h24_volume_usd_desc&pool_created_hour_max=24",
  "1-7d":
    "/onchain/pools/megafilter?networks=solana&page=1&sort=h24_volume_usd_desc&pool_created_hour_min=24&pool_created_hour_max=168",
  "7-30d":
    "/onchain/pools/megafilter?networks=solana&page=1&sort=h24_volume_usd_desc&pool_created_hour_min=168&pool_created_hour_max=720",
  "30d+":
    "/onchain/pools/megafilter?networks=solana&page=1&sort=h24_volume_usd_desc&pool_created_hour_min=720",
};

function hasProKey(env) {
  return typeof env?.COINGECKO_PRO_API_KEY === "string" && env.COINGECKO_PRO_API_KEY.trim().length > 0;
}

function getSolanaRpcUrl(env) {
  return (env?.SOLANA_RPC_URL && String(env.SOLANA_RPC_URL).trim()) || DEFAULT_SOLANA_RPC;
}

function getPublicBaseUrl(env, request) {
  if (env?.PUBLIC_BASE_URL && String(env.PUBLIC_BASE_URL).trim()) {
    return String(env.PUBLIC_BASE_URL).replace(/\/+$/, "");
  }
  if (request?.url) {
    try {
      return new URL(request.url).origin;
    } catch {
      return DEFAULT_PUBLIC_BASE_URL;
    }
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

function buildCorsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    ...extra,
  };
}

function jsonResponse(payload, status = 200, ttlSeconds = 0) {
  const cacheControl =
    ttlSeconds > 0
      ? `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}, stale-while-revalidate=60`
      : "no-store";
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Powered-By": "SolSurvive (CoinGecko API + Solana Mainnet RPC)",
    }),
  });
}

function buildIncludedMap(included) {
  const map = {};
  if (Array.isArray(included)) {
    for (const item of included) {
      if (item && item.id) {
        map[item.id] = item;
      }
    }
  }
  return map;
}

async function fetchJsonWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCoinGeckoPro(path, env) {
  const apiKey = env?.COINGECKO_PRO_API_KEY?.trim();
  const url = `${COINGECKO_PRO_BASE}${path}`;
  return fetchJsonWithTimeout(url, {
    headers: {
      Accept: "application/json",
      "x-cg-pro-api-key": apiKey,
      "User-Agent": "SolSurvive-Analytics/1.0",
    },
  });
}

async function fetchPublicJson(url) {
  return fetchJsonWithTimeout(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "SolSurvive-Analytics/1.0",
    },
  });
}

const FALLBACK_SOLANA_RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://solana.drpc.org",
  "https://api.mainnet-beta.solana.com",
];

async function solanaRpcCall(method, params, env) {
  const primary = getSolanaRpcUrl(env);
  const candidates = [primary, ...FALLBACK_SOLANA_RPCS.filter((u) => u !== primary)];
  const payload = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method,
    params,
  });

  for (const rpcUrl of candidates) {
    const res = await fetchJsonWithTimeout(rpcUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "SolSurvive-Analytics/1.0",
      },
      body: payload,
    });
    if (res.ok && res.data && !res.data.error && res.data.result !== undefined) {
      return { ok: true, result: res.data.result, rpcUrl };
    }
  }
  return { ok: false, result: null };
}

async function fetchSolanaEpoch(env) {
  const rpc = await solanaRpcCall("getEpochInfo", [], env);
  if (!rpc.ok || !rpc.result) {
    return { status: "unavailable" };
  }
  const r = rpc.result;
  const epochProgressPct =
    r.slotsInEpoch > 0 ? round2((r.slotIndex / r.slotsInEpoch) * 100) : 0;
  return {
    status: "ok",
    epoch: r.epoch,
    absoluteSlot: r.absoluteSlot,
    slotIndex: r.slotIndex,
    slotsInEpoch: r.slotsInEpoch,
    epochProgressPct,
    blockHeight: r.blockHeight ?? null,
    transactionCount: r.transactionCount ?? null,
  };
}

async function fetchSolanaMintAccount(mint, env) {
  if (!isValidSolanaAddress(mint)) {
    return { status: "invalid_mint", mint: mint || "" };
  }
  const rpc = await solanaRpcCall(
    "getAccountInfo",
    [mint, { encoding: "jsonParsed" }],
    env
  );
  if (!rpc.ok || !rpc.result?.value) {
    return { status: "unavailable", mint };
  }

  const val = rpc.result.value;
  const owner = String(val.owner || "");
  const info = val.data?.parsed?.info || {};
  const decimals = Number.isFinite(Number(info.decimals)) ? Number(info.decimals) : null;
  const rawSupply = info.supply ? String(info.supply) : null;
  const uiSupply =
    rawSupply !== null && decimals !== null
      ? Number(rawSupply) / Math.pow(10, decimals)
      : null;

  const mintAuthority = info.mintAuthority ?? null;
  const freezeAuthority = info.freezeAuthority ?? null;

  let tokenProgramLabel = "SPL Token";
  if (owner === SPL_TOKEN_2022_PROGRAM) {
    tokenProgramLabel = "SPL Token-2022";
  } else if (owner && owner !== SPL_TOKEN_PROGRAM) {
    tokenProgramLabel = "Custom Program";
  }

  return {
    status: "ok",
    mint,
    ownerProgram: owner,
    tokenProgramLabel,
    isToken2022: owner === SPL_TOKEN_2022_PROGRAM,
    mintAuthority,
    mintAuthorityRevoked: mintAuthority === null,
    freezeAuthority,
    freezeAuthorityRevoked: freezeAuthority === null,
    decimals,
    rawSupply,
    uiSupply,
    isInitialized: Boolean(info.isInitialized),
  };
}

async function fetchSolanaLargestHoldersFallback(mint, mintInfo, env) {
  if (!isValidSolanaAddress(mint)) return [];
  const rpc = await solanaRpcCall("getTokenLargestAccounts", [mint], env);
  if (!rpc.ok || !Array.isArray(rpc.result?.value)) return [];

  const totalUiSupply =
    mintInfo?.uiSupply && mintInfo.uiSupply > 0
      ? mintInfo.uiSupply
      : rpc.result.value.reduce((acc, item) => acc + toNumber(item.uiAmount, 0), 0);

  return rpc.result.value.slice(0, 20).map((item, idx) => {
    const amount = toNumber(item.uiAmountString ?? item.uiAmount, 0);
    const pct = totalUiSupply > 0 ? round2((amount / totalUiSupply) * 100) : 0;
    return {
      rank: idx + 1,
      address: String(item.address || ""),
      label: "Token Account (Solana RPC)",
      amount,
      percentage: pct,
      value: 0,
    };
  });
}

async function fetchCohortsData(env) {
  const pro = hasProKey(env);
  if (pro) {
    const entries = Object.entries(COHORT_MEGAFILTER_PATHS);
    const results = await Promise.all(
      entries.map(async ([key, path]) => {
        const res = await fetchCoinGeckoPro(path, env);
        return [key, res];
      })
    );

    const anyOk = results.some(([, r]) => r.ok && Array.isArray(r.data?.data));
    if (anyOk) {
      const cohortMap = {};
      for (const [key, res] of results) {
        const includedMap = buildIncludedMap(res.data?.included);
        const rows = Array.isArray(res.data?.data) ? res.data.data : [];
        cohortMap[key] = rows.map((p) => normalizePool(p, includedMap)).filter(Boolean);
      }
      return {
        dataMode: "coingecko-analyst",
        endpointsUsed: Object.values(COHORT_MEGAFILTER_PATHS),
        cohortMap,
      };
    }
  }

  const fallbackUrls = [
    `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/new_pools?page=1&include=dex,base_token`,
    `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/trending_pools?page=1&include=dex,base_token`,
    `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/pools?page=1&sort=h24_volume_usd_desc&include=dex,base_token`,
    `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/pools?page=2&sort=h24_volume_usd_desc&include=dex,base_token`,
  ];
  const responses = await Promise.all(fallbackUrls.map((u) => fetchPublicJson(u)));
  const combined = [];
  for (const r of responses) {
    if (r.ok && Array.isArray(r.data?.data)) {
      const includedMap = buildIncludedMap(r.data.included);
      for (const item of r.data.data) {
        const norm = normalizePool(item, includedMap);
        if (norm) combined.push(norm);
      }
    }
  }

  return {
    dataMode: "public-fallback",
    endpointsUsed: [
      "GET /networks/solana/new_pools (GeckoTerminal public fallback)",
      "GET /networks/solana/trending_pools (GeckoTerminal public fallback)",
      "GET /networks/solana/pools?sort=h24_volume_usd_desc (GeckoTerminal public fallback)",
    ],
    cohortMap: bucketPoolsByAge(combined),
  };
}

async function fetchTrendingPools(env) {
  const pro = hasProKey(env);
  let res = null;
  let dataMode = "public-fallback";

  if (pro) {
    res = await fetchCoinGeckoPro(
      "/onchain/networks/solana/trending_pools?page=1&include=dex,base_token",
      env
    );
    if (res.ok && Array.isArray(res.data?.data)) {
      dataMode = "coingecko-analyst";
    }
  }

  if (!res || !res.ok || !Array.isArray(res.data?.data)) {
    res = await fetchPublicJson(
      `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/trending_pools?page=1&include=dex,base_token`
    );
    dataMode = "public-fallback";
  }

  const includedMap = buildIncludedMap(res?.data?.included);
  const pools = Array.isArray(res?.data?.data)
    ? res.data.data
        .slice(0, 20)
        .map((p) => normalizePool(p, includedMap))
        .filter(Boolean)
    : [];

  return {
    generatedAt: new Date().toISOString(),
    dataMode,
    count: pools.length,
    pools,
    attribution: COINGECKO_ATTRIBUTION,
    attributionUrl: COINGECKO_API_URL,
  };
}

async function fetchCategoriesData(env) {
  const pro = hasProKey(env);
  let res = null;
  let dataMode = "public-fallback";

  if (pro) {
    res = await fetchCoinGeckoPro("/coins/categories?order=market_cap_desc", env);
    if (res.ok && Array.isArray(res.data)) {
      dataMode = "coingecko-analyst";
    }
  }

  if (!res || !res.ok || !Array.isArray(res.data)) {
    res = await fetchPublicJson(
      `${COINGECKO_PUBLIC_BASE}/coins/categories?order=market_cap_desc`
    );
    dataMode = "public-fallback";
  }

  return {
    dataMode,
    categories: Array.isArray(res?.data) ? res.data : [],
  };
}

async function fetchPoolMetadata(poolAddress, env) {
  const pro = hasProKey(env);
  let res = null;
  if (pro) {
    res = await fetchCoinGeckoPro(
      `/onchain/networks/solana/pools/${poolAddress}?include=dex,base_token`,
      env
    );
  }
  if (!res || !res.ok || !res.data?.data) {
    res = await fetchPublicJson(
      `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/pools/${poolAddress}?include=dex,base_token`
    );
  }
  if (!res.ok || !res.data?.data) return null;
  const includedMap = buildIncludedMap(res.data.included);
  return normalizePool(res.data.data, includedMap);
}

async function fetchTopPoolForMint(mintAddress, env) {
  const pro = hasProKey(env);
  let res = null;
  if (pro) {
    res = await fetchCoinGeckoPro(
      `/onchain/networks/solana/tokens/${mintAddress}/pools?page=1&include=dex,base_token`,
      env
    );
  }
  if (!res || !res.ok || !Array.isArray(res.data?.data)) {
    res = await fetchPublicJson(
      `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/tokens/${mintAddress}/pools?page=1&include=dex,base_token`
    );
  }
  if (!res.ok || !Array.isArray(res.data?.data) || res.data.data.length === 0) {
    return null;
  }
  const includedMap = buildIncludedMap(res.data.included);
  return normalizePool(res.data.data[0], includedMap);
}

async function fetchPoolOhlcv(poolAddress, env) {
  const pro = hasProKey(env);
  let res = null;
  if (pro) {
    res = await fetchCoinGeckoPro(
      `/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24`,
      env
    );
  }
  if (!res || !res.ok || !res.data?.data?.attributes?.ohlcv_list) {
    res = await fetchPublicJson(
      `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24`
    );
  }
  return Array.isArray(res?.data?.data?.attributes?.ohlcv_list)
    ? res.data.data.attributes.ohlcv_list
    : [];
}

async function fetchTokenTopHolders(mintAddress, mintInfo, env) {
  const pro = hasProKey(env);
  if (pro && isValidSolanaAddress(mintAddress)) {
    const res = await fetchCoinGeckoPro(
      `/onchain/networks/solana/tokens/${mintAddress}/top_holders`,
      env
    );
    const holders = res?.data?.data?.attributes?.holders;
    if (res.ok && Array.isArray(holders) && holders.length > 0) {
      return {
        source: "coingecko-analyst-top-holders",
        lastUpdatedAt: res.data.data.attributes.last_updated_at || null,
        holders,
      };
    }
  }

  const rpcHolders = await fetchSolanaLargestHoldersFallback(mintAddress, mintInfo, env);
  return {
    source: rpcHolders.length > 0 ? "solana-rpc-fallback" : "unavailable",
    lastUpdatedAt: new Date().toISOString(),
    holders: rpcHolders,
  };
}

async function buildSurvivalPayload(env) {
  const [cohortsData, solanaEpoch] = await Promise.all([
    fetchCohortsData(env),
    fetchSolanaEpoch(env),
  ]);

  const analysis = computeCohortSurvival(cohortsData.cohortMap, [10000, 50000, 250000]);
  return {
    ...analysis,
    dataMode: cohortsData.dataMode,
    endpointsUsed: cohortsData.endpointsUsed,
    solanaEpoch,
  };
}

async function buildNarrativesPayload(env) {
  const [catData, cohortsData, trendingData] = await Promise.all([
    fetchCategoriesData(env),
    fetchCohortsData(env),
    fetchTrendingPools(env),
  ]);

  const rotation = computeNarrativeRotation(catData.categories);
  const survival = computeCohortSurvival(cohortsData.cohortMap, [10000, 50000, 250000]);
  const weeklyStory = generateWeeklyDataStory(survival, rotation, trendingData.pools, {
    generatedAt: rotation.generatedAt,
  });

  return {
    ...rotation,
    dataMode: catData.dataMode,
    weeklyStory,
  };
}

async function buildForensicsPayload(url, env) {
  let poolParam = (url.searchParams.get("pool") || "").trim();
  let mintParam = (url.searchParams.get("mint") || "").trim();
  const queryParam = (url.searchParams.get("query") || "").trim();

  if (queryParam && !poolParam && !mintParam) {
    if (!isValidSolanaAddress(queryParam)) {
      return {
        error: "Invalid Solana address format. Expected base58 pool or SPL token mint address.",
        status: 400,
      };
    }
    const asPool = await fetchPoolMetadata(queryParam, env);
    if (asPool) {
      poolParam = asPool.address;
      mintParam = asPool.mint || "";
    } else {
      const topPool = await fetchTopPoolForMint(queryParam, env);
      if (topPool) {
        poolParam = topPool.address;
        mintParam = topPool.mint || queryParam;
      } else {
        return {
          error: `No active Solana pool found for address ${queryParam}.`,
          status: 404,
        };
      }
    }
  }

  if (poolParam && !isValidSolanaAddress(poolParam)) {
    return { error: "Invalid Solana pool address format.", status: 400 };
  }
  if (mintParam && !isValidSolanaAddress(mintParam)) {
    return { error: "Invalid Solana mint address format.", status: 400 };
  }

  let poolMeta = null;

  if (!poolParam && !mintParam) {
    const trending = await fetchTrendingPools(env);
    poolMeta = trending.pools[0] || null;
    if (!poolMeta) {
      return { error: "Unable to resolve a default trending Solana pool right now.", status: 503 };
    }
    poolParam = poolMeta.address;
    mintParam = poolMeta.mint || "";
  } else if (poolParam) {
    poolMeta = await fetchPoolMetadata(poolParam, env);
    if (!poolMeta) {
      const topPool = await fetchTopPoolForMint(poolParam, env);
      if (topPool) {
        poolMeta = topPool;
        poolParam = topPool.address;
        mintParam = mintParam || topPool.mint || "";
      } else {
        return { error: `Solana pool not found: ${poolParam}`, status: 404 };
      }
    } else if (!mintParam && poolMeta.mint) {
      mintParam = poolMeta.mint;
    }
  } else if (mintParam) {
    poolMeta = await fetchTopPoolForMint(mintParam, env);
    if (!poolMeta) {
      return { error: `No active Solana pools found for token mint: ${mintParam}`, status: 404 };
    }
    poolParam = poolMeta.address;
    mintParam = poolMeta.mint || mintParam;
  }

  const [ohlcv, solanaRpc] = await Promise.all([
    fetchPoolOhlcv(poolParam, env),
    mintParam
      ? fetchSolanaMintAccount(mintParam, env)
      : Promise.resolve({ status: "unavailable", mint: "" }),
  ]);

  const holdersResult = await fetchTokenTopHolders(mintParam, solanaRpc, env);
  const holderConcentration = computeHolderConcentration(holdersResult.holders);

  return {
    status: 200,
    generatedAt: new Date().toISOString(),
    dataMode: hasProKey(env) ? "coingecko-analyst" : "public-fallback",
    pool: {
      ...poolMeta,
      mint: mintParam || poolMeta.mint || "",
    },
    ohlcv,
    holdersSource: holdersResult.source,
    holdersLastUpdatedAt: holdersResult.lastUpdatedAt,
    holderConcentration,
    solanaRpc,
    attribution: COINGECKO_ATTRIBUTION,
    attributionUrl: COINGECKO_API_URL,
  };
}

async function withEdgeCache(request, ctx, ttlSeconds, producer) {
  const url = new URL(request.url);
  const bypass = url.searchParams.get("refresh") === "1";
  const cache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
  const cacheKey = new Request(url.toString(), { method: "GET" });

  if (cache && !bypass && ttlSeconds > 0) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      hitHeaders.set("X-SolSurvive-Cache", "HIT");
      return new Response(cached.body, {
        status: cached.status,
        statusText: cached.statusText,
        headers: hitHeaders,
      });
    }
  }

  const response = await producer();
  if (cache && !bypass && ttlSeconds > 0 && response.status === 200) {
    const toCache = response.clone();
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(cache.put(cacheKey, toCache));
    } else {
      await cache.put(cacheKey, toCache);
    }
  }

  const missHeaders = new Headers(response.headers);
  missHeaders.set("X-SolSurvive-Cache", bypass ? "BYPASS" : "MISS");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: missHeaders,
  });
}

export default {
  async fetch(request, env = {}, ctx = null) {
    const startMs = Date.now();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: buildCorsHeaders() });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(
        {
          error: "Method not allowed. Only GET requests are supported.",
          attribution: COINGECKO_ATTRIBUTION,
          attributionUrl: COINGECKO_API_URL,
        },
        405
      );
    }

    const mode = hasProKey(env) ? "coingecko-analyst" : "public-fallback";

    try {
      let response;

      if (pathname === "/api/health") {
        response = jsonResponse(
          {
            status: "ok",
            service: "solsurvive-coingecko",
            mode,
            timestamp: new Date().toISOString(),
            attribution: COINGECKO_ATTRIBUTION,
            attributionUrl: COINGECKO_API_URL,
          },
          200,
          0
        );
      } else if (pathname === "/") {
        const html = renderHomeHtml({
          publicBaseUrl: getPublicBaseUrl(env, request),
          mode,
        });
        response = new Response(html, {
          status: 200,
          headers: buildCorsHeaders({
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=60, s-maxage=60",
          }),
        });
      } else if (pathname === "/api/survival") {
        response = await withEdgeCache(request, ctx, 120, async () => {
          const payload = await buildSurvivalPayload(env);
          return jsonResponse(payload, 200, 120);
        });
      } else if (pathname === "/api/narratives") {
        response = await withEdgeCache(request, ctx, 180, async () => {
          const payload = await buildNarrativesPayload(env);
          return jsonResponse(payload, 200, 180);
        });
      } else if (pathname === "/api/trending") {
        response = await withEdgeCache(request, ctx, 90, async () => {
          const payload = await fetchTrendingPools(env);
          return jsonResponse(payload, 200, 90);
        });
      } else if (pathname === "/api/forensics") {
        response = await withEdgeCache(request, ctx, 90, async () => {
          const result = await buildForensicsPayload(url, env);
          if (result.error) {
            return jsonResponse(
              {
                error: result.error,
                attribution: COINGECKO_ATTRIBUTION,
                attributionUrl: COINGECKO_API_URL,
              },
              result.status || 400,
              0
            );
          }
          return jsonResponse(result, 200, 90);
        });
      } else if (pathname === "/embed") {
        response = await withEdgeCache(request, ctx, 120, async () => {
          const result = await buildForensicsPayload(url, env);
          const theme = url.searchParams.get("theme") === "light" ? "light" : "dark";
          if (result.error) {
            return new Response(
              `<!DOCTYPE html><html><body style="background:#0b111c;color:#f4f1ea;font-family:sans-serif;padding:20px"><p>SolSurvive Embed Error: ${escapeHtml(result.error)}</p><p><a href="${COINGECKO_API_URL}" style="color:#00d4ff">${escapeHtml(COINGECKO_ATTRIBUTION)}</a></p></body></html>`,
              {
                status: result.status || 400,
                headers: buildCorsHeaders({
                  "Content-Type": "text/html; charset=utf-8",
                  "Content-Security-Policy": "frame-ancestors *",
                }),
              }
            );
          }
          const html = renderEmbedHtml(result, {
            theme,
            publicBaseUrl: getPublicBaseUrl(env, request),
          });
          return new Response(html, {
            status: 200,
            headers: buildCorsHeaders({
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "public, max-age=120, s-maxage=120, stale-while-revalidate=60",
              "Content-Security-Policy": "frame-ancestors *",
            }),
          });
        });
      } else if (pathname === "/embed.svg") {
        response = await withEdgeCache(request, ctx, 120, async () => {
          const result = await buildForensicsPayload(url, env);
          const svg = result.error
            ? renderEmbedSvgCard({
                pool: { name: "Solana Pool Not Found", dexCategory: "solana" },
                holderConcentration: { riskTier: "UNAVAILABLE" },
                solanaRpc: { status: "unavailable" },
                ohlcv: [],
              })
            : renderEmbedSvgCard(result);
          return new Response(svg, {
            status: result.error ? result.status || 404 : 200,
            headers: buildCorsHeaders({
              "Content-Type": "image/svg+xml; charset=utf-8",
              "Cache-Control": result.error
                ? "no-store"
                : "public, max-age=120, s-maxage=120, stale-while-revalidate=60",
            }),
          });
        });
      } else {
        response = jsonResponse(
          {
            error: "Route not found",
            routes: [
              "/",
              "/api/health",
              "/api/survival",
              "/api/narratives",
              "/api/trending",
              "/api/forensics?pool=<poolAddr>&mint=<mintAddr>",
              "/embed?pool=<poolAddr>&mint=<mintAddr>&theme=dark",
              "/embed.svg?pool=<poolAddr>&mint=<mintAddr>",
            ],
            attribution: COINGECKO_ATTRIBUTION,
            attributionUrl: COINGECKO_API_URL,
          },
          404
        );
      }

      console.log(
        JSON.stringify({
          level: "info",
          event: "request_completed",
          method: request.method,
          path: pathname,
          status: response.status,
          mode,
          durationMs: Date.now() - startMs,
        })
      );

      return response;
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "request_failed",
          method: request.method,
          path: pathname,
          mode,
          error: err instanceof Error ? err.message : String(err),
          durationMs: Date.now() - startMs,
        })
      );
      return jsonResponse(
        {
          error: "Internal server error while processing live onchain telemetry.",
          attribution: COINGECKO_ATTRIBUTION,
          attributionUrl: COINGECKO_API_URL,
        },
        500
      );
    }
  },
};
