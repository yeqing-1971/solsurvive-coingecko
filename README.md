# SolSurvive — Solana Long-Tail Survival, Narrative Rotation & Embeddable Forensics Engine

> **CoinGecko API × Superteam Solana "Long Tail" Hackathon — Analytics, Data & Media Track**
>
> **Live Demo:** [https://solsurvive-coingecko.yeqingzhu1971.workers.dev](https://solsurvive-coingecko.yeqingzhu1971.workers.dev)
>
> **Demo Video (Unlisted Walkthrough):** [https://youtu.be/hIAOWRDWfxg](https://youtu.be/hIAOWRDWfxg)
>
> **Attribution:** [Market & Onchain Data powered by CoinGecko API](https://www.coingecko.com/en/api)

### Live Self-Updating Writer Chart Embeds (Powered by `/embed.svg`)
Writers and analysts can embed live, continuously updating Solana OHLCV + Non-LP Whale HHI + Solana RPC authority cards directly in Substack, Ghost, or GitHub Markdown:

![SolSurvive Live Forensics Card — Trending Solana Pool 1](https://solsurvive-coingecko.yeqingzhu1971.workers.dev/embed.svg?pool=HdngvFTYVLFETcmv5ND3G3upH4yNR5r6NLyFUJtYD5mo&mint=7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump)

![SolSurvive Live Forensics Card — Trending Solana Pool 2](https://solsurvive-coingecko.yeqingzhu1971.workers.dev/embed.svg?pool=3KFCgJ5R3zshW8hTDbzjSrrKSRYmKvsMfhc4Vo4iddxD&mint=J8PSdNP3QewKq2Z1JJJFDMaqF7KcaiJhR7gbr5KZpump)

---

## What SolSurvive Solves

Most Solana token dashboards show isolated snapshots—a single price chart or a raw list of new launches—leaving researchers, journalists, and crypto analysts to piece together the long-tail story by hand.

**SolSurvive** turns live **CoinGecko Analyst API** on-chain telemetry and **live Solana Mainnet JSON-RPC** state into a zero-dependency, edge-cached **editorial data-journalism terminal & embeddable chart engine**:

1. **Launchpad Survival & Graduation Cliff Study:** Samples 4 age-stratified Solana cohorts (`0-24h`, `1-7d`, `7-30d`, `30d+`) from CoinGecko's Analyst-exclusive `megafilter`, computes real-liquidity survival rates (`$10K` / `$50K` / `$250K`), a **Kaplan-Meier cumulative checkpoint survival curve**, and a **DEX Graduation Matrix** tracking venue migration from PumpSwap to Raydium CLMM, Raydium, Meteora, and Orca.
2. **Solana & Long-Tail Narrative Rotation + 1-Click Publish Desk:** Tracks capital rotation across `RWA`, `AI`, `DePIN`, `AI Agents`, `Solana Memes`, `Pump.fun`, `Token-2022`, and `Solana Ecosystem` via Volume-to-MCap turnover velocity, and auto-generates a publication-ready **5-post X thread** and **Substack/Ghost Markdown brief** where every single figure is directly traceable to live CoinGecko timestamps and endpoints.
3. **Live Token Forensics & Embeddable Writer Chart Studio:** Combines live 24h OHLCV candlestick charts, CoinGecko Analyst `top_holders` **Non-LP Whale Concentration & Herfindahl-Hirschman Index (HHI)** (filtering out LP pools from EOA whales), and live Solana Mainnet RPC `mintAuthority` / `freezeAuthority` / `Token-2022` verification into 1-click **`<iframe>`** and **live SVG Markdown** (`![Live Chart](.../embed.svg?pool=...)`) embeds for newsletters, blogs, and research reports.

---

## How CoinGecko API is Used

All market and DEX analytics are computed dynamically on the Cloudflare Workers edge from live CoinGecko API endpoints (zero hardcoded or synthetic figures).

| Feature | CoinGecko API Endpoint | Plan Tier | Analytics Computed |
| :--- | :--- | :--- | :--- |
| **Age-Banded Survival Cohorts** | `GET /onchain/pools/megafilter?networks=solana&page=1&sort=h24_volume_usd_desc&pool_created_hour_min=...&pool_created_hour_max=...` (4 cohorts: `0-24h`, `1-7d`, `7-30d`, `30d+`) | **Analyst (Exclusive)** | Liquidity pass rates (`$10K`/`$50K`/`$250K`), Kaplan-Meier cumulative survival curve, median reserves, buy/sell ratio, DEX graduation shares |
| **Non-LP Whale Concentration & HHI** | `GET /onchain/networks/solana/tokens/{mint}/top_holders` | **Analyst (Exclusive)** | Separates LP/AMM pools from Non-LP EOAs to compute `nonLpTop10Pct`, `lpPct`, `HHI = sum(pct^2)`, and `DISTRIBUTED` / `MODERATE` / `CONCENTRATED` / `CRITICAL_WHALE` risk tier |
| **24h Live OHLCV Candlesticks** | `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=24` | Onchain / Pro | Real hourly candlestick wicks, bodies, closing line & volume histogram in UI, `/embed`, and `/embed.svg` |
| **Trending Solana Pool Discovery** | `GET /onchain/networks/solana/trending_pools?page=1&include=dex,base_token` | Onchain / Pro | 1-click forensics quick-picks, top pool metadata & live editorial dispatch highlights |
| **Pool & Mint Resolution** | `GET /onchain/networks/solana/pools/{pool_address}?include=dex,base_token` & `GET /onchain/networks/solana/tokens/{mint}/pools?page=1` | Onchain / Pro | Seamless lookup whether a writer supplies a Solana pool address OR an SPL token mint address |
| **Solana & Long-Tail Narrative Rotation** | `GET /coins/categories?order=market_cap_desc` | Core / Pro | Tracks `real-world-assets-rwa`, `artificial-intelligence`, `depin`, `ai-agents`, `solana-meme-coins`, `pump-fun`, `token-2022`, `solana-ecosystem` for 24h momentum & Volume/MCap velocity |

**Graceful Public Fallback (Zero-Key Judge Runs):**
- In production, `COINGECKO_PRO_API_KEY` is stored strictly server-side as a Cloudflare Worker secret (`wrangler secret put COINGECKO_PRO_API_KEY`) and is **never** exposed in any browser response, SVG, or log.
- If a judge runs SolSurvive locally without `COINGECKO_PRO_API_KEY`, the Worker automatically falls back to public CoinGecko (`api.coingecko.com`), public GeckoTerminal (`api.geckoterminal.com/api/v2`), and Solana Mainnet RPC (`getTokenLargestAccounts`) while flagging `dataMode: "public-fallback"`.

---

## How Solana is Used

SolSurvive pairs CoinGecko's off-chain/DEX intelligence directly with **live Solana Mainnet JSON-RPC** (with automatic multi-node failover across public mainnet RPC endpoints):

1. **Live Chain Telemetry (`getEpochInfo`):** Renders the live Solana Mainnet Epoch, Slot, and Epoch progress directly in the terminal masthead and `/api/survival` payload.
2. **Real-Time SPL Mint Safety Verification (`getAccountInfo` with `encoding: "jsonParsed"`):** Reads actual on-chain SPL Mint state for every inspected token (`MINT REVOKED` vs `MINT ACTIVE`, `FREEZE REVOKED` vs `FREEZE ACTIVE`, Classic SPL Token vs **SPL Token-2022**, live `decimals` & `supply`).
3. **On-Chain Largest Accounts Fallback (`getTokenLargestAccounts`):** Computes live supply concentration when running without a CoinGecko Analyst key.

---

## What Was Built from Dec 1, 2026 Onwards

This entire project was designed, built, and tested from scratch for the CoinGecko API × Superteam Solana "Long Tail" Hackathon:

- **`src/analytics.js`:** Zero-dependency ES module implementing age-cohort survival rates, Kaplan-Meier checkpoint attrition series, DEX venue graduation shares, Non-LP whale HHI decomposition, Solana narrative velocity & momentum scoring, automated provenance-grounded Markdown/X-thread editorial story generation, and self-contained SVG candlestick + forensics card rendering.
- **`src/ui.js`:** Zero-CDN dark editorial terminal web application (`GET /`) with inline SVG charts, interactive `$10K`/`$50K`/`$250K` threshold switcher, sortable cohort & narrative matrices, 1-click X-thread/Markdown copy & download, and standalone light/dark iframe widget renderer (`GET /embed`).
- **`src/worker.js`:** Edge-cached Cloudflare Worker (`caches.default`, 90s–180s TTL) with structured JSON observability logs, CORS headers, `frame-ancestors *` embed support, CoinGecko Analyst API integration with automatic public fallback, and live Solana Mainnet JSON-RPC verification.
- **`tests/test_solsurvive.mjs`:** 13 automated Node 24 tests verifying survival math, DEX graduation shifts, non-LP HHI tiers, narrative velocity sorting, editorial story provenance, SVG XML safety, client JS syntax validity, Worker route handling, and zero-secret leakage.

---

## Quickstart Setup

```bash
# 1. Run all 13 automated unit & security tests (Node 20+, zero dependencies)
npm test

# 2. Run locally with Wrangler (works with or without an API key)
cp .env.example .dev.vars
npx wrangler dev

# 3. Deploy to Cloudflare Workers with encrypted Analyst secret
npx wrangler secret put COINGECKO_PRO_API_KEY
npx wrangler deploy
```

---

## API & Embed Reference

| Route | Content-Type | Cache TTL | Description |
| :--- | :--- | :---: | :--- |
| `GET /` | `text/html` | 60s | Interactive Editorial Data-Journalism Web App |
| `GET /api/survival` | `application/json` | 120s | Live 4-cohort survival rates, Kaplan-Meier attrition curve, DEX graduation matrix & Solana Epoch |
| `GET /api/narratives` | `application/json` | 180s | Live Solana/Long-Tail narrative rotation metrics + auto-generated X thread & Markdown brief |
| `GET /api/trending` | `application/json` | 90s | Top 20 live trending Solana pools with DEX & mint metadata |
| `GET /api/forensics?pool=<pool>&mint=<mint>` | `application/json` | 90s | Live 24h OHLCV, Non-LP Top-10 Whale Concentration & HHI, and Solana Mainnet RPC mint/freeze authorities |
| `GET /embed?pool=<pool>&mint=<mint>&theme=dark` | `text/html` | 120s | Frameable (`frame-ancestors *`) standalone widget (`theme=dark` or `theme=light`) for Substack, Ghost, WordPress & blogs |
| `GET /embed.svg?pool=<pool>&mint=<mint>` | `image/svg+xml` | 120s | Dynamically rendered live SVG candlestick + whale risk + Solana authority card for Markdown & GitHub READMEs |
| `GET /api/health` | `application/json` | 0s | Service health & active mode (`coingecko-analyst` or `public-fallback`) |

---

## Attribution

**Market & Onchain Data powered by CoinGecko API** — [https://www.coingecko.com/en/api](https://www.coingecko.com/en/api)

Live SPL Mint & Epoch verification powered by Solana Mainnet JSON-RPC.
