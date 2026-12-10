/**
 * SolSurvive — Editorial Data-Journalism Web App & Embeddable Widget Renderer
 * Zero external CDN dependencies. Inline SVG visualizations + responsive dark terminal UI.
 *
 * Market & Onchain Data powered by CoinGecko API (https://www.coingecko.com/en/api)
 */

import {
  COINGECKO_ATTRIBUTION,
  COINGECKO_API_URL,
  escapeHtml,
  formatPrice,
  formatPct,
  formatUsd,
  shortenAddress,
  toNumber,
  round2,
} from "./analytics.js";

/**
 * Renders an interactive inline SVG OHLCV candlestick chart for HTML embeds.
 */
function buildInlineOhlcvSvg(rawOhlcv, theme = "dark") {
  const isLight = theme === "light";
  const bg = isLight ? "#f8fafc" : "#080d16";
  const border = isLight ? "#dbe3ee" : "#1b283f";
  const grid = isLight ? "#e2e8f0" : "#1d293e";
  const labelColor = isLight ? "#475569" : "#7c93b5";
  const upColor = isLight ? "#059669" : "#14f195";
  const downColor = isLight ? "#dc2626" : "#ff5c7c";
  const lineColor = isLight ? "#0284c7" : "#00d4ff";

  const candles = [...(Array.isArray(rawOhlcv) ? rawOhlcv : [])]
    .filter((c) => Array.isArray(c) && c.length >= 6)
    .map((c) => ({
      ts: toNumber(c[0], 0),
      o: toNumber(c[1], 0),
      h: toNumber(c[2], 0),
      l: toNumber(c[3], 0),
      c: toNumber(c[4], 0),
      v: Math.max(0, toNumber(c[5], 0)),
    }))
    .filter((c) => c.h > 0 && c.l > 0)
    .sort((a, b) => a.ts - b.ts)
    .slice(-24);

  const W = 560;
  const H = 190;
  const padL = 10;
  const padR = 72;
  const priceTop = 18;
  const priceBottom = 136;
  const volTop = 144;
  const volBottom = 178;

  if (candles.length === 0) {
    return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="OHLCV chart unavailable">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${bg}" stroke="${border}"/>
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="${labelColor}" font-size="12">Live 24h OHLCV candles unavailable for this pool</text>
    </svg>`;
  }

  let minLow = Infinity;
  let maxHigh = -Infinity;
  let maxVol = 0;
  for (const c of candles) {
    if (c.l < minLow) minLow = c.l;
    if (c.h > maxHigh) maxHigh = c.h;
    if (c.v > maxVol) maxVol = c.v;
  }
  const span = maxHigh > minLow ? maxHigh - minLow : Math.max(maxHigh * 0.05, 1e-9);
  const yFor = (p) => round2(priceBottom - ((p - minLow) / span) * (priceBottom - priceTop));
  const mid = minLow + span / 2;

  const plotW = W - padL - padR;
  const slotW = plotW / candles.length;
  const bodyW = Math.max(4, Math.min(14, Math.floor(slotW * 0.62)));

  const pts = [];
  const shapes = candles
    .map((c, i) => {
      const cx = round2(padL + i * slotW + slotW / 2);
      const yH = yFor(c.h);
      const yL = yFor(c.l);
      const yO = yFor(c.o);
      const yC = yFor(c.c);
      const up = c.c >= c.o;
      const col = up ? upColor : downColor;
      const top = Math.min(yO, yC);
      const h = Math.max(1.5, Math.abs(yC - yO));
      pts.push(`${cx},${yC}`);
      const vh = maxVol > 0 ? Math.max(1, round2((c.v / maxVol) * (volBottom - volTop))) : 1;
      const vy = round2(volBottom - vh);
      return `<line x1="${cx}" y1="${yH}" x2="${cx}" y2="${yL}" stroke="${col}" stroke-width="1.3"/>` +
        `<rect x="${round2(cx - bodyW / 2)}" y="${round2(top)}" width="${bodyW}" height="${round2(h)}" rx="1" fill="${col}"/>` +
        `<rect x="${round2(cx - bodyW / 2)}" y="${vy}" width="${bodyW}" height="${vh}" fill="${col}" opacity="0.28"/>`;
    })
    .join("");

  return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="24-hour hourly OHLCV candlestick chart">
    <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${bg}" stroke="${border}"/>
    <line x1="${padL}" y1="${priceTop}" x2="${W - padR}" y2="${priceTop}" stroke="${grid}" stroke-dasharray="3,3"/>
    <line x1="${padL}" y1="${round2((priceTop + priceBottom) / 2)}" x2="${W - padR}" y2="${round2((priceTop + priceBottom) / 2)}" stroke="${grid}" stroke-dasharray="3,3"/>
    <line x1="${padL}" y1="${priceBottom}" x2="${W - padR}" y2="${priceBottom}" stroke="${grid}" stroke-dasharray="3,3"/>
    <text x="${W - 8}" y="${priceTop + 4}" text-anchor="end" fill="${labelColor}" font-size="10" font-family="ui-monospace, Menlo, monospace">${escapeHtml(formatPrice(maxHigh))}</text>
    <text x="${W - 8}" y="${round2((priceTop + priceBottom) / 2) + 4}" text-anchor="end" fill="${labelColor}" font-size="10" font-family="ui-monospace, Menlo, monospace">${escapeHtml(formatPrice(mid))}</text>
    <text x="${W - 8}" y="${priceBottom + 3}" text-anchor="end" fill="${labelColor}" font-size="10" font-family="ui-monospace, Menlo, monospace">${escapeHtml(formatPrice(minLow))}</text>
    <polyline fill="none" stroke="${lineColor}" stroke-opacity="0.35" stroke-width="1.4" points="${pts.join(" ")}"/>
    ${shapes}
  </svg>`;
}

/**
 * Renders the standalone embeddable HTML widget (`GET /embed?pool=...&mint=...&theme=dark|light`).
 * Designed for Substack, Ghost, Medium, Notion, and newsletter iframes.
 */
export function renderEmbedHtml(forensics, options = {}) {
  const theme = options.theme === "light" ? "light" : "dark";
  const publicBaseUrl = options.publicBaseUrl || "https://solsurvive-coingecko.yeqingzhu1971.workers.dev";
  const pool = forensics?.pool || {};
  const holders = forensics?.holderConcentration || {};
  const rpc = forensics?.solanaRpc || {};
  const generatedAt = forensics?.generatedAt || new Date().toISOString();

  const change = toNumber(pool.priceChange24h, 0);
  const changeClass = change >= 0 ? "pos" : "neg";
  const riskTier = String(holders.riskTier || "UNAVAILABLE");
  const riskClass =
    riskTier === "DISTRIBUTED"
      ? "pos"
      : riskTier === "MODERATE"
        ? "info"
        : riskTier === "CONCENTRATED"
          ? "warn"
          : riskTier === "CRITICAL_WHALE"
            ? "neg"
            : "muted";

  const rpcOk = rpc.status === "ok";
  const mintText = rpcOk ? (rpc.mintAuthorityRevoked ? "Mint Revoked" : "Mint Active") : "Mint N/A";
  const mintCls = rpcOk ? (rpc.mintAuthorityRevoked ? "pos" : "neg") : "muted";
  const freezeText = rpcOk ? (rpc.freezeAuthorityRevoked ? "Freeze Revoked" : "Freeze Active") : "Freeze N/A";
  const freezeCls = rpcOk ? (rpc.freezeAuthorityRevoked ? "pos" : "neg") : "muted";
  const progText = rpc.tokenProgramLabel || "SPL Token";

  const chartSvg = buildInlineOhlcvSvg(forensics?.ohlcv, theme);
  const appLink = `${publicBaseUrl}/#forensics`;

  return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(pool.name || "Solana Pool")} — SolSurvive Live Forensics Embed</title>
<style>
  :root {
    --bg: #0b111c;
    --panel: #0f1829;
    --border: #20304a;
    --text: #f4f1ea;
    --muted: #8fa3bf;
    --pos: #14f195;
    --neg: #ff5c7c;
    --info: #00d4ff;
    --warn: #f5a623;
  }
  html[data-theme="light"] {
    --bg: #ffffff;
    --panel: #f8fafc;
    --border: #d8e1ec;
    --text: #0f172a;
    --muted: #475569;
    --pos: #059669;
    --neg: #dc2626;
    --info: #0284c7;
    --warn: #d97706;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 12px;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
  }
  .card {
    max-width: 680px;
    margin: 0 auto;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--panel);
    overflow: hidden;
  }
  .accent { height: 4px; background: linear-gradient(90deg, #14f195, #00d4ff, #9945ff); }
  .inner { padding: 14px 16px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .kicker { font: 700 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 1.2px; color: var(--pos); text-transform: uppercase; }
  h1 { margin: 5px 0 3px; font: 700 20px/1.2 Georgia, "Times New Roman", serif; }
  .sub { font: 500 11px/1.4 ui-monospace, Menlo, monospace; color: var(--muted); }
  .price-box { text-align: right; }
  .price { font: 700 20px/1.1 ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
  .chg { font: 700 12px/1.4 ui-monospace, Menlo, monospace; }
  .chart-wrap { margin: 12px 0; }
  .chart-svg { width: 100%; height: auto; display: block; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
  @media (max-width: 520px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .metric { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
  .metric-label { font-size: 10px; color: var(--muted); margin-bottom: 3px; }
  .metric-val { font: 700 14px/1.2 ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
  .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .badge {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 8px; border-radius: 999px; border: 1px solid var(--border);
    background: var(--bg); font: 700 10px/1 ui-monospace, Menlo, monospace; text-transform: uppercase;
  }
  .pos { color: var(--pos); border-color: color-mix(in srgb, var(--pos) 45%, var(--border)); }
  .neg { color: var(--neg); border-color: color-mix(in srgb, var(--neg) 45%, var(--border)); }
  .info { color: var(--info); border-color: color-mix(in srgb, var(--info) 45%, var(--border)); }
  .warn { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 45%, var(--border)); }
  .muted { color: var(--muted); }
  .foot {
    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
    padding-top: 10px; border-top: 1px solid var(--border);
    font-size: 11px; color: var(--muted);
  }
  a { color: var(--info); text-decoration: none; }
  a:hover { text-decoration: underline; }
</style>
</head>
<body>
  <article class="card">
    <div class="accent"></div>
    <div class="inner">
      <div class="top">
        <div>
          <div class="kicker">SolSurvive • Live Solana Forensics</div>
          <h1>${escapeHtml(pool.name || "Solana Pool")}</h1>
          <div class="sub">${escapeHtml(String(pool.dexCategory || "solana").toUpperCase())} · Pool ${escapeHtml(shortenAddress(pool.address || "", 5, 4))} · Mint ${escapeHtml(shortenAddress(pool.mint || "", 5, 4))}</div>
        </div>
        <div class="price-box">
          <div class="price">${escapeHtml(formatPrice(pool.priceUsd))}</div>
          <div class="chg ${changeClass}">24H ${escapeHtml(formatPct(change))}</div>
        </div>
      </div>

      <div class="chart-wrap">${chartSvg}</div>

      <div class="grid">
        <div class="metric">
          <div class="metric-label">Liquidity Reserve</div>
          <div class="metric-val">${escapeHtml(formatUsd(pool.reserveUsd))}</div>
        </div>
        <div class="metric">
          <div class="metric-label">24h Volume</div>
          <div class="metric-val info">${escapeHtml(formatUsd(pool.volume24h))}</div>
        </div>
        <div class="metric">
          <div class="metric-label">Non-LP Top-10</div>
          <div class="metric-val ${riskClass}">${toNumber(holders.nonLpTop10Pct, 0).toFixed(1)}%</div>
        </div>
        <div class="metric">
          <div class="metric-label">Whale HHI</div>
          <div class="metric-val">${Math.round(toNumber(holders.hhi, 0)).toLocaleString("en-US")}</div>
        </div>
      </div>

      <div class="badges">
        <span class="badge ${riskClass}">Risk: ${escapeHtml(riskTier.replace("_", " "))}</span>
        <span class="badge ${mintCls}">${escapeHtml(mintText)}</span>
        <span class="badge ${freezeCls}">${escapeHtml(freezeText)}</span>
        <span class="badge info">${escapeHtml(progText)}</span>
        <span class="badge muted">LP Held: ${toNumber(holders.lpPct, 0).toFixed(1)}%</span>
      </div>

      <footer class="foot">
        <span><a href="${COINGECKO_API_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(COINGECKO_ATTRIBUTION)}</a> · Live Solana RPC</span>
        <span>${escapeHtml(generatedAt.replace("T", " ").slice(0, 16))} UTC · <a href="${escapeHtml(appLink)}" target="_blank" rel="noopener noreferrer">Open Terminal ↗</a></span>
      </footer>
    </div>
  </article>
</body>
</html>`;
}

/**
 * Renders the flagship Editorial Data-Journalism Web App (`GET /`).
 */
export function renderHomeHtml({
  publicBaseUrl = "https://solsurvive-coingecko.yeqingzhu1971.workers.dev",
  mode = "coingecko-analyst",
} = {}) {
  const configJson = JSON.stringify({
    publicBaseUrl,
    mode,
    attribution: COINGECKO_ATTRIBUTION,
    attributionUrl: COINGECKO_API_URL,
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>SolSurvive — Solana Long-Tail Survival, Narrative Rotation &amp; Forensics</title>
<meta name="description" content="Live Solana long-tail launchpad survival cohort analysis, narrative rotation tracker, non-LP whale concentration HHI, and embeddable writer chart studio powered by CoinGecko Analyst API and Solana Mainnet RPC."/>
<style>
  :root {
    --bg: #070b12;
    --bg-elev: #0d1422;
    --bg-card: #10192b;
    --bg-hover: #152137;
    --border: #1e2d47;
    --border-strong: #2d4266;
    --text: #f4f1ea;
    --text-dim: #9db0cb;
    --text-muted: #6c809e;
    --green: #14f195;
    --cyan: #00d4ff;
    --purple: #9945ff;
    --amber: #f5a623;
    --red: #ff5c7c;
    --serif: Georgia, "Iowan Old Style", "Times New Roman", serif;
    --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    --mono: ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: var(--sans); line-height: 1.5; }
  body {
    background-image:
      radial-gradient(ellipse 80% 45% at 20% -10%, rgba(20, 241, 149, 0.08), transparent 60%),
      radial-gradient(ellipse 60% 40% at 85% 0%, rgba(0, 212, 255, 0.07), transparent 55%);
  }
  a { color: var(--cyan); text-decoration: none; }
  a:hover { text-decoration: underline; }
  button { font-family: inherit; cursor: pointer; }
  .mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }

  /* Top Masthead */
  .topbar {
    position: sticky; top: 0; z-index: 40;
    background: rgba(7, 11, 18, 0.9);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border);
  }
  .topbar-inner {
    max-width: 1260px; margin: 0 auto; padding: 11px 20px;
    display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  }
  .brand { display: flex; align-items: center; gap: 11px; }
  .brand-mark {
    width: 30px; height: 30px; border-radius: 7px;
    background: linear-gradient(135deg, var(--green), var(--cyan) 55%, var(--purple));
    display: grid; place-items: center; color: #051018; font: 900 15px/1 var(--mono);
    box-shadow: 0 0 20px rgba(20, 241, 149, 0.25);
  }
  .brand-title { font: 700 17px/1.1 var(--serif); letter-spacing: 0.4px; }
  .brand-sub { font: 600 10px/1 var(--mono); color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px; margin-top: 2px; }

  .telemetry-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5px 10px; border-radius: 999px;
    border: 1px solid var(--border); background: var(--bg-elev);
    font: 600 11px/1 var(--mono); color: var(--text-dim);
  }
  .pill-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); box-shadow: 0 0 8px var(--green); }
  .pill-dot.amber { background: var(--amber); box-shadow: 0 0 8px var(--amber); }
  .btn-ghost {
    padding: 6px 11px; border-radius: 8px; border: 1px solid var(--border-strong);
    background: var(--bg-card); color: var(--text); font: 600 11px/1 var(--mono);
    transition: border-color 0.15s, background 0.15s;
  }
  .btn-ghost:hover { border-color: var(--cyan); background: var(--bg-hover); }

  /* Layout */
  .container { max-width: 1260px; margin: 0 auto; padding: 22px 20px 56px; }

  /* Editorial Hero */
  .hero {
    border: 1px solid var(--border); border-radius: 16px;
    background: linear-gradient(160deg, rgba(16, 25, 43, 0.96), rgba(10, 16, 28, 0.98));
    padding: 24px 26px; margin-bottom: 20px; position: relative; overflow: hidden;
  }
  .hero::before {
    content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px;
    background: linear-gradient(90deg, var(--green), var(--cyan), var(--purple));
  }
  .hero-kicker {
    font: 700 11px/1 var(--mono); letter-spacing: 1.4px; text-transform: uppercase;
    color: var(--green); margin-bottom: 10px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  }
  .hero h1 {
    margin: 0 0 10px; font: 700 clamp(22px, 3vw, 33px)/1.18 var(--serif); color: var(--text);
    max-width: 980px;
  }
  .hero-sub { margin: 0 0 20px; font-size: 14.5px; color: var(--text-dim); max-width: 920px; }

  .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  @media (max-width: 920px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 520px) { .kpi-grid { grid-template-columns: 1fr; } }
  .kpi-card {
    background: rgba(7, 11, 18, 0.72); border: 1px solid var(--border); border-radius: 11px;
    padding: 13px 15px;
  }
  .kpi-label { font: 600 10.5px/1.2 var(--mono); text-transform: uppercase; letter-spacing: 0.8px; color: var(--text-muted); margin-bottom: 6px; }
  .kpi-value { font: 700 22px/1.15 var(--mono); color: var(--text); }
  .kpi-delta { font: 600 11.5px/1.3 var(--mono); color: var(--text-dim); margin-top: 5px; }

  /* Tabs */
  .tabs {
    display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px;
    border-bottom: 1px solid var(--border); padding-bottom: 12px;
  }
  .tab-btn {
    padding: 10px 16px; border-radius: 10px; border: 1px solid var(--border);
    background: var(--bg-elev); color: var(--text-dim);
    font: 600 13px/1 var(--sans); display: inline-flex; align-items: center; gap: 8px;
    transition: all 0.15s;
  }
  .tab-btn:hover { border-color: var(--border-strong); color: var(--text); }
  .tab-btn.active {
    background: linear-gradient(135deg, rgba(20, 241, 149, 0.14), rgba(0, 212, 255, 0.12));
    border-color: var(--green); color: var(--text);
    box-shadow: 0 0 18px rgba(20, 241, 149, 0.12);
  }
  .tab-num {
    font: 700 10px/1 var(--mono); padding: 3px 6px; border-radius: 5px;
    background: rgba(255, 255, 255, 0.08); color: var(--cyan);
  }
  .section { display: none; }
  .section.active { display: block; }

  /* Panels & Controls */
  .panel {
    background: var(--bg-card); border: 1px solid var(--border); border-radius: 14px;
    padding: 18px 20px; margin-bottom: 16px;
  }
  .panel-head {
    display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .panel-title { margin: 0; font: 700 17px/1.25 var(--serif); }
  .panel-desc { margin: 3px 0 0; font-size: 13px; color: var(--text-dim); }

  .two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  @media (max-width: 960px) { .two-col { grid-template-columns: 1fr; } }

  .segmented { display: inline-flex; background: var(--bg); border: 1px solid var(--border); border-radius: 9px; padding: 3px; gap: 3px; }
  .seg-btn {
    border: none; background: transparent; color: var(--text-dim);
    padding: 6px 12px; border-radius: 6px; font: 700 12px/1 var(--mono);
  }
  .seg-btn.active { background: var(--green); color: #051119; }

  .svg-box {
    width: 100%; background: #080d16; border: 1px solid var(--border);
    border-radius: 10px; padding: 10px; overflow: hidden;
  }
  .svg-box svg { width: 100%; height: auto; display: block; }

  /* Tables */
  .table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; background: #090f1a; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th {
    text-align: left; padding: 10px 12px; font: 700 10.5px/1.2 var(--mono);
    text-transform: uppercase; letter-spacing: 0.7px; color: var(--text-muted);
    border-bottom: 1px solid var(--border); background: #0c1423; white-space: nowrap;
    cursor: pointer; user-select: none;
  }
  th:hover { color: var(--cyan); }
  td {
    padding: 10px 12px; border-bottom: 1px solid rgba(30, 45, 71, 0.55);
    vertical-align: middle; white-space: nowrap;
  }
  tr:last-child td { border-bottom: none; }
  tbody tr:hover { background: rgba(0, 212, 255, 0.05); }
  .num { text-align: right; font-family: var(--mono); font-variant-numeric: tabular-nums; }

  /* Badges & Colors */
  .pos { color: var(--green); }
  .neg { color: var(--red); }
  .cyan { color: var(--cyan); }
  .amber { color: var(--amber); }
  .muted { color: var(--text-muted); }

  .tag {
    display: inline-block; padding: 3px 8px; border-radius: 999px;
    font: 700 10px/1.1 var(--mono); letter-spacing: 0.4px; text-transform: uppercase;
    border: 1px solid var(--border-strong); background: rgba(255, 255, 255, 0.04);
  }
  .tag.pos { color: var(--green); border-color: rgba(20, 241, 149, 0.45); background: rgba(20, 241, 149, 0.09); }
  .tag.neg { color: var(--red); border-color: rgba(255, 92, 124, 0.45); background: rgba(255, 92, 124, 0.09); }
  .tag.cyan { color: var(--cyan); border-color: rgba(0, 212, 255, 0.45); background: rgba(0, 212, 255, 0.09); }
  .tag.amber { color: var(--amber); border-color: rgba(245, 166, 35, 0.45); background: rgba(245, 166, 35, 0.09); }

  /* Story / Thread Desk */
  .story-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn-primary {
    padding: 8px 14px; border-radius: 8px; border: none;
    background: linear-gradient(135deg, var(--green), var(--cyan));
    color: #04111a; font: 700 12px/1 var(--mono);
  }
  .btn-primary:hover { filter: brightness(1.08); }
  .thread-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 10px; }
  .tweet-card {
    background: #080e18; border: 1px solid var(--border); border-radius: 10px; padding: 13px;
    display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
  }
  .tweet-body { white-space: pre-wrap; font-size: 13px; color: var(--text); margin: 0; font-family: var(--sans); }
  .code-box {
    width: 100%; min-height: 210px; background: #070c15; color: #d6e4f8;
    border: 1px solid var(--border); border-radius: 10px; padding: 13px;
    font: 12px/1.55 var(--mono); resize: vertical;
  }

  /* Forensics Controls */
  .search-bar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
  .input-addr {
    flex: 1; min-width: 260px; padding: 10px 14px; border-radius: 9px;
    border: 1px solid var(--border-strong); background: #080d16; color: var(--text);
    font: 13px/1.2 var(--mono);
  }
  .input-addr:focus { outline: none; border-color: var(--cyan); }
  .chips { display: flex; gap: 7px; flex-wrap: wrap; margin-bottom: 14px; }
  .chip {
    padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border);
    background: #09101c; color: var(--text-dim); font: 600 11.5px/1 var(--mono);
    display: inline-flex; align-items: center; gap: 6px;
  }
  .chip:hover, .chip.active { border-color: var(--green); color: var(--text); background: rgba(20, 241, 149, 0.1); }

  .embed-preview-img {
    width: 100%; max-width: 680px; border-radius: 10px; border: 1px solid var(--border);
    display: block; background: #080d16;
  }
  .snippet-block {
    background: #070c15; border: 1px solid var(--border); border-radius: 9px; padding: 10px 12px;
    font: 11.5px/1.45 var(--mono); color: #cde1fa; word-break: break-all; margin-top: 6px;
  }

  .legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; font: 600 11px/1.2 var(--mono); color: var(--text-dim); }
  .legend-item { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }

  .note-box {
    margin-top: 12px; padding: 11px 14px; border-radius: 9px;
    border-left: 3px solid var(--cyan); background: rgba(0, 212, 255, 0.06);
    font-size: 12.5px; color: var(--text-dim);
  }
  .loading-state { padding: 36px; text-align: center; color: var(--text-muted); font-family: var(--mono); font-size: 13px; }
  .toast {
    position: fixed; bottom: 20px; right: 20px; z-index: 90;
    background: var(--green); color: #041219; padding: 10px 16px; border-radius: 9px;
    font: 700 12px/1 var(--mono); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
    opacity: 0; pointer-events: none; transform: translateY(10px); transition: all 0.2s;
  }
  .toast.show { opacity: 1; transform: translateY(0); }

  footer.site-footer {
    margin-top: 32px; padding-top: 18px; border-top: 1px solid var(--border);
    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;
    font-size: 12.5px; color: var(--text-muted);
  }
  .footer-links { display: flex; gap: 14px; flex-wrap: wrap; font-family: var(--mono); font-size: 11.5px; }
</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <div class="brand-mark">S</div>
        <div>
          <div class="brand-title">SolSurvive</div>
          <div class="brand-sub">Solana Long-Tail Survival &amp; Editorial Forensics</div>
        </div>
      </div>
      <div class="telemetry-pills">
        <span class="pill" id="pill-epoch"><span class="pill-dot"></span><span>Solana Mainnet: Loading…</span></span>
        <span class="pill" id="pill-mode"><span class="pill-dot${mode === "coingecko-analyst" ? "" : " amber"}"></span><span>${mode === "coingecko-analyst" ? "CoinGecko Analyst Live" : "Public Fallback Mode"}</span></span>
        <span class="pill" id="pill-updated">Syncing UTC…</span>
        <button class="btn-ghost" id="btn-refresh" type="button">↻ Refresh Live Data</button>
      </div>
    </div>
  </header>

  <main class="container">
    <section class="hero">
      <div class="hero-kicker">
        <span>LIVE RESEARCH DISPATCH</span>
        <span>•</span>
        <a href="${COINGECKO_API_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(COINGECKO_ATTRIBUTION)}</a>
      </div>
      <h1 id="hero-title">The Solana Launchpad Graduation Cliff: Live Cohort Readout</h1>
      <p class="hero-sub" id="hero-subtitle">Computing live cross-cohort liquidity survival, DEX graduation shares, Solana narrative capital velocity, non-LP whale HHI, and on-chain SPL authority proofs…</p>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">30d+ Median Liquidity</div>
          <div class="kpi-value pos" id="kpi-reserve">—</div>
          <div class="kpi-delta" id="kpi-reserve-sub">vs 0–24h launch window</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">PumpSwap -&gt; Mature AMM Shift</div>
          <div class="kpi-value cyan" id="kpi-shift">—</div>
          <div class="kpi-delta" id="kpi-shift-sub">0–24h vs 30d+ venue share</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Top Narrative Momentum</div>
          <div class="kpi-value" id="kpi-narrative">—</div>
          <div class="kpi-delta" id="kpi-narrative-sub">24h change &amp; vol/mcap velocity</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Sampled Cohort 24h Volume</div>
          <div class="kpi-value" id="kpi-volume">—</div>
          <div class="kpi-delta" id="kpi-volume-sub">active Solana pools analyzed</div>
        </div>
      </div>
    </section>

    <nav class="tabs" role="tablist" aria-label="SolSurvive Research Modules">
      <button class="tab-btn active" data-tab="survival" role="tab" aria-selected="true" type="button">
        <span class="tab-num">01</span> Launchpad Survival &amp; Graduation Cliff
      </button>
      <button class="tab-btn" data-tab="narratives" role="tab" aria-selected="false" type="button">
        <span class="tab-num">02</span> Narrative Rotation &amp; Story Desk
      </button>
      <button class="tab-btn" data-tab="forensics" role="tab" aria-selected="false" type="button">
        <span class="tab-num">03</span> Token Forensics &amp; Embeddable Chart Studio
      </button>
    </nav>

    <!-- TAB 1: SURVIVAL -->
    <section id="tab-survival" class="section active">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Cohort Liquidity Survival &amp; Kaplan-Meier Attrition Curve</h2>
            <p class="panel-desc">Select the real USD liquidity bar to compare cohort pass rates and cumulative Kaplan-Meier survival across pool ages.</p>
          </div>
          <div class="segmented" id="threshold-selector" role="group" aria-label="Liquidity threshold">
            <button class="seg-btn" data-threshold="10000" type="button">$10K Liq</button>
            <button class="seg-btn active" data-threshold="50000" type="button">$50K Liq</button>
            <button class="seg-btn" data-threshold="250000" type="button">$250K Liq</button>
          </div>
        </div>

        <div class="two-col">
          <div>
            <div class="svg-box" id="chart-survival"><div class="loading-state">Loading live CoinGecko age cohorts…</div></div>
            <div class="legend">
              <span class="legend-item"><span class="swatch" style="background:#14f195"></span>Cohort Pass Rate (&gt;= Threshold)</span>
              <span class="legend-item"><span class="swatch" style="background:#00d4ff"></span>Kaplan-Meier Cumulative Survival</span>
            </div>
          </div>
          <div>
            <div class="svg-box" id="chart-dex"><div class="loading-state">Computing DEX graduation matrix…</div></div>
            <div class="legend">
              <span class="legend-item"><span class="swatch" style="background:#9945ff"></span>PumpSwap</span>
              <span class="legend-item"><span class="swatch" style="background:#00d4ff"></span>Raydium CLMM</span>
              <span class="legend-item"><span class="swatch" style="background:#3b82f6"></span>Raydium</span>
              <span class="legend-item"><span class="swatch" style="background:#14f195"></span>Meteora</span>
              <span class="legend-item"><span class="swatch" style="background:#f5a623"></span>Orca</span>
              <span class="legend-item"><span class="swatch" style="background:#64748b"></span>Other</span>
            </div>
          </div>
        </div>

        <div class="note-box" id="methodology-note">Methodology: Loading live cohort telemetry…</div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Sortable Age Cohort Telemetry Matrix</h2>
            <p class="panel-desc">Click any column header to sort cohorts. Click a pool below to inspect live OHLCV, non-LP whale HHI &amp; Solana RPC authorities.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table id="cohort-table">
            <thead>
              <tr>
                <th data-sort="cohort">Age Cohort</th>
                <th class="num" data-sort="sampleSize">Sample</th>
                <th class="num" data-sort="passRate">Pass Rate</th>
                <th class="num" data-sort="kmSurvival">KM Cumulative</th>
                <th class="num" data-sort="medianReserveUsd">Median Reserve</th>
                <th class="num" data-sort="totalVolume24hUsd">24h Volume</th>
                <th class="num" data-sort="buySellRatio">Buy/Sell</th>
                <th class="num" data-sort="pumpswapSharePct">PumpSwap %</th>
                <th class="num" data-sort="matureAmmSharePct">Mature AMM %</th>
              </tr>
            </thead>
            <tbody id="cohort-tbody">
              <tr><td colspan="9" class="loading-state">Fetching live CoinGecko megafilter cohorts…</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Cohort Leader Pools (Click to Run Forensics)</h2>
            <p class="panel-desc">Top live pools by 24h volume within each age bracket.</p>
          </div>
          <div class="segmented" id="cohort-pool-filter">
            <button class="seg-btn active" data-cohort="0-24h" type="button">0–24h</button>
            <button class="seg-btn" data-cohort="1-7d" type="button">1–7d</button>
            <button class="seg-btn" data-cohort="7-30d" type="button">7–30d</button>
            <button class="seg-btn" data-cohort="30d+" type="button">30d+</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Pool</th>
                <th>DEX</th>
                <th class="num">Price</th>
                <th class="num">24h %</th>
                <th class="num">Liquidity</th>
                <th class="num">24h Volume</th>
                <th class="num">Buy/Sell</th>
                <th class="num">Action</th>
              </tr>
            </thead>
            <tbody id="cohort-pools-tbody">
              <tr><td colspan="8" class="loading-state">Loading cohort leaders…</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 2: NARRATIVES & STORY DESK -->
    <section id="tab-narratives" class="section">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Solana &amp; Long-Tail Narrative Capital Velocity</h2>
            <p class="panel-desc">Comparing 24h market-cap momentum and Volume-to-MCap turnover across RWA, AI, DePIN, AI Agents, Solana Memes, Pump.fun, Token-2022 &amp; Solana Ecosystem.</p>
          </div>
        </div>
        <div class="svg-box" id="chart-narratives"><div class="loading-state">Loading CoinGecko narrative categories…</div></div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Narrative Rotation Leaderboard</h2>
            <p class="panel-desc">Ranked by Momentum Score (24h change + capital velocity). Click headers to re-sort.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table id="narrative-table">
            <thead>
              <tr>
                <th data-nsort="name">Narrative Category</th>
                <th class="num" data-nsort="marketCapUsd">Market Cap</th>
                <th class="num" data-nsort="change24hPct">24h Change</th>
                <th class="num" data-nsort="volume24hUsd">24h Volume</th>
                <th class="num" data-nsort="volumeToMcapVelocity">Vol/MCap Velocity</th>
                <th class="num" data-nsort="shareOfTrackedMcapPct">Tracked Share</th>
                <th data-nsort="rotationSignal">Rotation Signal</th>
              </tr>
            </thead>
            <tbody id="narrative-tbody">
              <tr><td colspan="7" class="loading-state">Loading live category rotation…</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Editorial Data Journalism Desk — 1-Click Publish</h2>
            <p class="panel-desc">Auto-generated directly from live CoinGecko API figures &amp; timestamps (zero fabricated numbers).</p>
          </div>
          <div class="story-actions">
            <div class="segmented" id="story-mode">
              <button class="seg-btn active" data-smode="thread" type="button">X Thread (5 Posts)</button>
              <button class="seg-btn" data-smode="markdown" type="button">Substack Markdown</button>
            </div>
            <button class="btn-primary" id="btn-copy-thread" type="button">Copy X Thread</button>
            <button class="btn-ghost" id="btn-copy-md" type="button">Copy Markdown Brief</button>
            <button class="btn-ghost" id="btn-dl-md" type="button">Download .md</button>
          </div>
        </div>
        <div id="story-thread-view" class="thread-grid"></div>
        <div id="story-md-view" style="display:none">
          <textarea class="code-box" id="story-md-text" readonly></textarea>
        </div>
      </div>
    </section>

    <!-- TAB 3: FORENSICS & EMBED STUDIO -->
    <section id="tab-forensics" class="section">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Live Solana Token Forensics &amp; Embeddable Writer Chart Studio</h2>
            <p class="panel-desc">Pick a live trending Solana pool or paste any Solana pool / SPL token mint address for live OHLCV, Analyst non-LP whale HHI, Solana RPC authority checks &amp; embeddable charts.</p>
          </div>
        </div>

        <form class="search-bar" id="forensics-form">
          <input class="input-addr" id="forensics-input" type="text" placeholder="Paste Solana Pool address or SPL Token Mint address…" autocomplete="off" spellcheck="false"/>
          <button class="btn-primary" type="submit">Run Live Forensics</button>
        </form>

        <div class="chips" id="trending-chips">
          <span class="muted mono" style="font-size:11.5px">Loading trending Solana pools…</span>
        </div>

        <div id="forensics-content">
          <div class="loading-state">Select a trending pool above to run live CoinGecko Analyst + Solana RPC forensics…</div>
        </div>
      </div>
    </section>

    <footer class="site-footer">
      <div>
        <strong style="color:var(--text)">SolSurvive</strong> ·
        <a href="${COINGECKO_API_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(COINGECKO_ATTRIBUTION)}</a> ·
        Live Solana Mainnet JSON-RPC
      </div>
      <div class="footer-links">
        <a href="/api/survival" target="_blank">/api/survival</a>
        <a href="/api/narratives" target="_blank">/api/narratives</a>
        <a href="/api/trending" target="_blank">/api/trending</a>
        <a href="/api/forensics" target="_blank">/api/forensics</a>
        <a href="/embed" target="_blank">/embed</a>
        <a href="/embed.svg" target="_blank">/embed.svg</a>
        <a href="/api/health" target="_blank">/api/health</a>
      </div>
    </footer>
  </main>

  <div class="toast" id="toast">Copied to clipboard</div>

<script>
(function() {
  const CFG = ${configJson};
  const STATE = {
    survival: null,
    narratives: null,
    trending: null,
    forensics: null,
    threshold: 50000,
    selectedCohort: "0-24h",
    cohortSortKey: "cohort",
    cohortSortDir: 1,
    narrativeSortKey: "momentumScore",
    narrativeSortDir: -1,
    embedTheme: "dark",
    activePool: "",
    activeMint: ""
  };

  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtUsd(val) {
    const n = Number(val) || 0;
    const abs = Math.abs(n);
    const s = n < 0 ? "-" : "";
    if (abs >= 1e12) return s + "$" + (abs / 1e12).toFixed(2) + "T";
    if (abs >= 1e9) return s + "$" + (abs / 1e9).toFixed(2) + "B";
    if (abs >= 1e6) return s + "$" + (abs / 1e6).toFixed(2) + "M";
    if (abs >= 1e3) return s + "$" + (abs / 1e3).toFixed(1) + "K";
    if (abs >= 1) return s + "$" + abs.toFixed(2);
    if (abs === 0) return "$0.00";
    return s + "$" + abs.toFixed(4);
  }

  function fmtPrice(val) {
    const n = Number(val) || 0;
    if (n <= 0) return "$0.00";
    if (n >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (n >= 1) return "$" + n.toFixed(4);
    if (n >= 0.01) return "$" + n.toFixed(5);
    if (n >= 0.0001) return "$" + n.toFixed(6);
    return "$" + n.toExponential(2);
  }

  function fmtPct(val) {
    const n = Number(val) || 0;
    return (n > 0 ? "+" : "") + n.toFixed(2) + "%";
  }

  function shortAddr(addr) {
    if (!addr || addr.length < 12) return addr || "—";
    return addr.slice(0, 5) + "…" + addr.slice(-4);
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(function() { el.classList.remove("show"); }, 2200);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showToast(label || "Copied to clipboard");
      }).catch(function() {
        fallbackCopy(text, label);
      });
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast(label || "Copied"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function activateTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach(function(b) {
      const active = b.getAttribute("data-tab") === tabName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".section").forEach(function(s) {
      s.classList.toggle("active", s.id === "tab-" + tabName);
    });
    if (history.replaceState) {
      history.replaceState(null, "", "#" + tabName);
    }
  }

  document.querySelectorAll(".tab-btn").forEach(function(btn) {
    btn.addEventListener("click", function() {
      activateTab(btn.getAttribute("data-tab"));
    });
  });

  $("threshold-selector").addEventListener("click", function(e) {
    const btn = e.target.closest("button[data-threshold]");
    if (!btn) return;
    STATE.threshold = Number(btn.getAttribute("data-threshold"));
    $("threshold-selector").querySelectorAll("button").forEach(function(b) {
      b.classList.toggle("active", b === btn);
    });
    renderSurvivalSection();
  });

  $("cohort-pool-filter").addEventListener("click", function(e) {
    const btn = e.target.closest("button[data-cohort]");
    if (!btn) return;
    STATE.selectedCohort = btn.getAttribute("data-cohort");
    $("cohort-pool-filter").querySelectorAll("button").forEach(function(b) {
      b.classList.toggle("active", b === btn);
    });
    renderCohortLeaderPools();
  });

  $("cohort-table").querySelector("thead").addEventListener("click", function(e) {
    const th = e.target.closest("th[data-sort]");
    if (!th) return;
    const key = th.getAttribute("data-sort");
    if (STATE.cohortSortKey === key) STATE.cohortSortDir *= -1;
    else { STATE.cohortSortKey = key; STATE.cohortSortDir = key === "cohort" ? 1 : -1; }
    renderCohortTable();
  });

  $("narrative-table").querySelector("thead").addEventListener("click", function(e) {
    const th = e.target.closest("th[data-nsort]");
    if (!th) return;
    const key = th.getAttribute("data-nsort");
    if (STATE.narrativeSortKey === key) STATE.narrativeSortDir *= -1;
    else { STATE.narrativeSortKey = key; STATE.narrativeSortDir = key === "name" ? 1 : -1; }
    renderNarrativeTable();
  });

  $("story-mode").addEventListener("click", function(e) {
    const btn = e.target.closest("button[data-smode]");
    if (!btn) return;
    const mode = btn.getAttribute("data-smode");
    $("story-mode").querySelectorAll("button").forEach(function(b) {
      b.classList.toggle("active", b === btn);
    });
    $("story-thread-view").style.display = mode === "thread" ? "grid" : "none";
    $("story-md-view").style.display = mode === "markdown" ? "block" : "none";
  });

  $("btn-copy-thread").addEventListener("click", function() {
    const story = STATE.narratives && STATE.narratives.weeklyStory;
    if (!story) return;
    copyText(story.xThread.join("\\n\\n---\\n\\n"), "Copied 5-post X thread!");
  });

  $("btn-copy-md").addEventListener("click", function() {
    const story = STATE.narratives && STATE.narratives.weeklyStory;
    if (!story) return;
    copyText(story.markdownBrief, "Copied Substack Markdown brief!");
  });

  $("btn-dl-md").addEventListener("click", function() {
    const story = STATE.narratives && STATE.narratives.weeklyStory;
    if (!story) return;
    const blob = new Blob([story.markdownBrief], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "solsurvive-dispatch-" + (story.generatedAt || "").slice(0, 10) + ".md";
    a.click();
    showToast("Downloaded Markdown dispatch");
  });

  $("forensics-form").addEventListener("submit", function(e) {
    e.preventDefault();
    const val = $("forensics-input").value.trim();
    if (!val) return;
    loadForensics({ query: val });
  });

  $("btn-refresh").addEventListener("click", function() {
    loadAll(true);
  });

  function renderHero() {
    const surv = STATE.survival;
    const nar = STATE.narratives;
    if (surv) {
      if (surv.headlineInsight) {
        $("hero-title").textContent = surv.headlineInsight.title;
        $("hero-subtitle").textContent = surv.headlineInsight.subtitle;
      }
      const cliff = surv.graduationCliff || {};
      $("kpi-reserve").textContent = fmtUsd(cliff.medianReserve30dUsd || 0);
      $("kpi-reserve-sub").textContent =
        "0–24h: " + fmtUsd(cliff.medianReserve0_24hUsd || 0) +
        (cliff.medianReserveMultiple > 0 ? " (" + cliff.medianReserveMultiple + "x)" : "");

      $("kpi-shift").textContent =
        (cliff.pumpswapShare0_24hPct || 0).toFixed(0) + "% -> " + (cliff.pumpswapShare30dPct || 0).toFixed(0) + "%";
      $("kpi-shift-sub").textContent =
        "Mature AMMs hold " + (cliff.matureAmmShare30dPct || 0).toFixed(1) + "% of 30d+ leaders";

      $("kpi-volume").textContent = fmtUsd(surv.summary ? surv.summary.totalCohortVolume24hUsd : 0);
      $("kpi-volume-sub").textContent =
        (surv.summary ? surv.summary.totalPoolsAnalyzed : 0) + " live Solana pools across 4 cohorts";

      if (surv.solanaEpoch && surv.solanaEpoch.status === "ok") {
        $("pill-epoch").innerHTML =
          '<span class="pill-dot"></span><span>Solana Epoch #' +
          esc(surv.solanaEpoch.epoch) + " · Slot " +
          esc(Number(surv.solanaEpoch.absoluteSlot).toLocaleString("en-US")) + "</span>";
      } else {
        $("pill-epoch").innerHTML = '<span class="pill-dot amber"></span><span>Solana Mainnet RPC</span>';
      }

      if (surv.dataMode) {
        const isPro = surv.dataMode === "coingecko-analyst";
        $("pill-mode").innerHTML =
          '<span class="pill-dot' + (isPro ? "" : " amber") + '"></span><span>' +
          (isPro ? "CoinGecko Analyst Live" : "Public Fallback Mode") + "</span>";
      }
      if (surv.generatedAt) {
        $("pill-updated").textContent = "Updated " + surv.generatedAt.slice(11, 19) + " UTC";
      }
    }

    if (nar && nar.leaders && nar.leaders.length > 0) {
      const top = nar.leaders[0];
      const cls = top.change24hPct >= 0 ? "pos" : "neg";
      $("kpi-narrative").className = "kpi-value " + cls;
      $("kpi-narrative").textContent = top.name;
      $("kpi-narrative-sub").textContent =
        fmtPct(top.change24hPct) + " 24h · " + top.volumeToMcapVelocity.toFixed(1) + "% vol/mcap";
    }
  }

  function renderSurvivalSection() {
    const surv = STATE.survival;
    if (!surv) return;
    $("methodology-note").textContent = surv.methodologyNote || "";
    renderSurvivalSvg(surv);
    renderDexSvg(surv);
    renderCohortTable();
    renderCohortLeaderPools();
  }

  function renderSurvivalSvg(surv) {
    const tKey = String(STATE.threshold);
    const series = (surv.kaplanMeier && surv.kaplanMeier[tKey]) || [];
    const W = 560, H = 265, padL = 44, padR = 20, padT = 26, padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (!series.length) {
      $("chart-survival").innerHTML = '<div class="loading-state">No cohort series available.</div>';
      return;
    }

    const yFor = function(pct) { return +(padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH).toFixed(1); };
    let grid = "";
    [0, 25, 50, 75, 100].forEach(function(v) {
      const y = yFor(v);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#1a263b" stroke-dasharray="3,3"/>';
      grid += '<text x="' + (padL - 8) + '" y="' + (y + 3) + '" text-anchor="end" fill="#6f85a6" font-size="10" font-family="ui-monospace, Menlo, monospace">' + v + '%</text>';
    });

    const slotW = plotW / series.length;
    const barW = Math.min(48, slotW * 0.36);
    let bars = "";
    const kmPoints = [];

    series.forEach(function(item, i) {
      const cx = padL + i * slotW + slotW / 2;
      const barY = yFor(item.cohortSurvivalRatePct);
      const barH = Math.max(2, padT + plotH - barY);
      const kmY = yFor(item.kmCumulativeSurvivalPct);
      kmPoints.push(cx.toFixed(1) + "," + kmY.toFixed(1));

      bars += '<g><title>' + esc(item.cohort + ": Pass Rate " + item.cohortSurvivalRatePct + "%, KM Cumulative " + item.kmCumulativeSurvivalPct + "%, Median Liq " + fmtUsd(item.medianReserveUsd)) + '</title>';
      bars += '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + barY + '" width="' + barW.toFixed(1) + '" height="' + barH.toFixed(1) + '" rx="4" fill="#14f195" fill-opacity="0.78"/>';
      bars += '<text x="' + cx.toFixed(1) + '" y="' + Math.max(padT - 6, barY - 6) + '" text-anchor="middle" fill="#d4ffe9" font-size="10.5" font-weight="700" font-family="ui-monospace, Menlo, monospace">' + item.cohortSurvivalRatePct.toFixed(0) + '%</text>';
      bars += '<text x="' + cx.toFixed(1) + '" y="' + (H - 22) + '" text-anchor="middle" fill="#cbd5e1" font-size="11" font-weight="700" font-family="ui-monospace, Menlo, monospace">' + esc(item.cohort) + '</text>';
      bars += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#6f85a6" font-size="9.5" font-family="ui-monospace, Menlo, monospace">n=' + item.sampleSize + ' · ' + esc(fmtUsd(item.medianReserveUsd)) + '</text>';
      bars += '</g>';
    });

    let kmLine = '<polyline fill="none" stroke="#00d4ff" stroke-width="2.5" points="' + kmPoints.join(" ") + '"/>';
    series.forEach(function(item, i) {
      const cx = padL + i * slotW + slotW / 2;
      const kmY = yFor(item.kmCumulativeSurvivalPct);
      kmLine += '<circle cx="' + cx.toFixed(1) + '" cy="' + kmY.toFixed(1) + '" r="4.5" fill="#080d16" stroke="#00d4ff" stroke-width="2.5"/>';
      kmLine += '<text x="' + (cx + 10).toFixed(1) + '" y="' + (kmY + 13).toFixed(1) + '" fill="#00d4ff" font-size="9.5" font-weight="700" font-family="ui-monospace, Menlo, monospace">KM ' + item.kmCumulativeSurvivalPct.toFixed(0) + '%</text>';
    });

    $("chart-survival").innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cohort survival chart">' +
      '<text x="' + padL + '" y="14" fill="#8fa3bf" font-size="10" font-weight="700" letter-spacing="0.8" font-family="ui-monospace, Menlo, monospace">SURVIVAL AT &gt;= ' + esc(fmtUsd(STATE.threshold)) + ' REAL LIQUIDITY</text>' +
      grid + bars + kmLine + '</svg>';
  }

  function renderDexSvg(surv) {
    const order = surv.cohortOrder || ["0-24h", "1-7d", "7-30d", "30d+"];
    const dexColors = {
      "pumpswap": "#9945ff",
      "raydium-clmm": "#00d4ff",
      "raydium": "#3b82f6",
      "meteora": "#14f195",
      "orca": "#f5a623",
      "other": "#64748b"
    };
    const buckets = ["pumpswap", "raydium-clmm", "raydium", "meteora", "orca", "other"];
    const W = 560, H = 265, padL = 62, padR = 20, padT = 30, rowH = 38, gap = 14;
    const barMaxW = W - padL - padR;

    let rows = "";
    order.forEach(function(key, idx) {
      const c = surv.cohorts[key];
      if (!c) return;
      const y = padT + idx * (rowH + gap);
      rows += '<text x="' + (padL - 10) + '" y="' + (y + 23) + '" text-anchor="end" fill="#e2e8f0" font-size="11.5" font-weight="700" font-family="ui-monospace, Menlo, monospace">' + esc(key) + '</text>';
      rows += '<rect x="' + padL + '" y="' + y + '" width="' + barMaxW + '" height="' + rowH + '" rx="5" fill="#0f1829"/>';

      let cursor = padL;
      buckets.forEach(function(b) {
        const share = (c.dexShare && c.dexShare[b] && c.dexShare[b].sharePct) || 0;
        if (share <= 0) return;
        const w = (share / 100) * barMaxW;
        rows += '<g><title>' + esc(key + " · " + b + ": " + share.toFixed(1) + "% (" + c.dexShare[b].count + " pools)") + '</title>';
        rows += '<rect x="' + cursor.toFixed(1) + '" y="' + y + '" width="' + Math.max(2, w).toFixed(1) + '" height="' + rowH + '" fill="' + dexColors[b] + '"/>';
        if (w >= 34) {
          rows += '<text x="' + (cursor + w / 2).toFixed(1) + '" y="' + (y + 23) + '" text-anchor="middle" fill="#050b12" font-size="10" font-weight="800" font-family="ui-monospace, Menlo, monospace">' + share.toFixed(0) + '%</text>';
        }
        rows += '</g>';
        cursor += w;
      });
    });

    $("chart-dex").innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="DEX graduation share stacked bar chart">' +
      '<text x="' + padL + '" y="16" fill="#8fa3bf" font-size="10" font-weight="700" letter-spacing="0.8" font-family="ui-monospace, Menlo, monospace">DEX &amp; LAUNCHPAD VENUE SHARE BY POOL AGE (% OF COHORT POOLS)</text>' +
      rows + '</svg>';
  }

  function renderCohortTable() {
    const surv = STATE.survival;
    if (!surv) return;
    const tKey = String(STATE.threshold);
    const kmMap = {};
    ((surv.kaplanMeier && surv.kaplanMeier[tKey]) || []).forEach(function(k) {
      kmMap[k.cohort] = k.kmCumulativeSurvivalPct;
    });

    const rows = (surv.cohortOrder || []).map(function(key, idx) {
      const c = surv.cohorts[key];
      return {
        idx: idx,
        cohort: key,
        label: c.label,
        sampleSize: c.sampleSize,
        passRate: (c.survivalByThreshold[tKey] && c.survivalByThreshold[tKey].survivalRatePct) || 0,
        kmSurvival: kmMap[key] || 0,
        medianReserveUsd: c.medianReserveUsd,
        totalVolume24hUsd: c.totalVolume24hUsd,
        buySellRatio: c.buySellRatio,
        pumpswapSharePct: c.pumpswapSharePct,
        matureAmmSharePct: c.matureAmmSharePct
      };
    });

    const sortKey = STATE.cohortSortKey;
    const dir = STATE.cohortSortDir;
    rows.sort(function(a, b) {
      if (sortKey === "cohort") return (a.idx - b.idx) * dir;
      return ((a[sortKey] || 0) - (b[sortKey] || 0)) * dir;
    });

    $("cohort-tbody").innerHTML = rows.map(function(r) {
      return '<tr>' +
        '<td><strong>' + esc(r.cohort) + '</strong> <span class="muted" style="font-size:11.5px">(' + esc(r.label.split("(")[1] ? r.label.split("(")[1].replace(")", "") : "") + ')</span></td>' +
        '<td class="num">' + r.sampleSize + '</td>' +
        '<td class="num pos"><strong>' + r.passRate.toFixed(1) + '%</strong></td>' +
        '<td class="num cyan">' + r.kmSurvival.toFixed(1) + '%</td>' +
        '<td class="num">' + esc(fmtUsd(r.medianReserveUsd)) + '</td>' +
        '<td class="num">' + esc(fmtUsd(r.totalVolume24hUsd)) + '</td>' +
        '<td class="num">' + r.buySellRatio.toFixed(2) + 'x</td>' +
        '<td class="num">' + r.pumpswapSharePct.toFixed(1) + '%</td>' +
        '<td class="num pos">' + r.matureAmmSharePct.toFixed(1) + '%</td>' +
      '</tr>';
    }).join("");
  }

  function renderCohortLeaderPools() {
    const surv = STATE.survival;
    if (!surv) return;
    const c = surv.cohorts[STATE.selectedCohort];
    const pools = (c && c.topPools) || [];
    if (!pools.length) {
      $("cohort-pools-tbody").innerHTML = '<tr><td colspan="8" class="loading-state">No pools sampled in this age bracket.</td></tr>';
      return;
    }

    $("cohort-pools-tbody").innerHTML = pools.map(function(p) {
      const chgCls = p.priceChange24h >= 0 ? "pos" : "neg";
      return '<tr>' +
        '<td><strong>' + esc(p.name) + '</strong><div class="mono muted" style="font-size:10.5px">' + esc(shortAddr(p.address)) + '</div></td>' +
        '<td><span class="tag cyan">' + esc(p.dexCategory) + '</span></td>' +
        '<td class="num">' + esc(fmtPrice(p.priceUsd)) + '</td>' +
        '<td class="num ' + chgCls + '">' + esc(fmtPct(p.priceChange24h)) + '</td>' +
        '<td class="num">' + esc(fmtUsd(p.reserveUsd)) + '</td>' +
        '<td class="num">' + esc(fmtUsd(p.volume24h)) + '</td>' +
        '<td class="num">' + Number(p.buySellRatio || 0).toFixed(2) + 'x</td>' +
        '<td class="num"><button class="btn-ghost" type="button" data-inspect-pool="' + esc(p.address) + '" data-inspect-mint="' + esc(p.mint || "") + '">Inspect Forensics -&gt;</button></td>' +
      '</tr>';
    }).join("");

    $("cohort-pools-tbody").querySelectorAll("button[data-inspect-pool]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        const pool = btn.getAttribute("data-inspect-pool");
        const mint = btn.getAttribute("data-inspect-mint");
        activateTab("forensics");
        $("forensics-input").value = pool;
        loadForensics({ pool: pool, mint: mint });
      });
    });
  }

  function renderNarrativeSection() {
    const nar = STATE.narratives;
    if (!nar) return;
    renderNarrativeSvg(nar);
    renderNarrativeTable();
    renderStoryDesk(nar.weeklyStory);
  }

  function renderNarrativeSvg(nar) {
    const list = nar.narratives || [];
    if (!list.length) {
      $("chart-narratives").innerHTML = '<div class="loading-state">No narrative categories returned.</div>';
      return;
    }

    const maxVel = Math.max(10, Math.max.apply(null, list.map(function(n) { return n.volumeToMcapVelocity; })));
    const W = 980, rowH = 32, gap = 10, padL = 195, padR = 165, padT = 30;
    const H = padT + list.length * (rowH + gap) + 14;
    const barWMax = W - padL - padR;

    let body = "";
    list.forEach(function(n, idx) {
      const y = padT + idx * (rowH + gap);
      const w = Math.max(4, (n.volumeToMcapVelocity / maxVel) * barWMax);
      const col = n.change24hPct >= 0 ? "#14f195" : "#ff5c7c";
      body += '<text x="' + (padL - 12) + '" y="' + (y + 20) + '" text-anchor="end" fill="#f1f5f9" font-size="12" font-weight="600">' + esc(n.name) + '</text>';
      body += '<rect x="' + padL + '" y="' + y + '" width="' + barWMax + '" height="' + rowH + '" rx="5" fill="#0d1524"/>';
      body += '<rect x="' + padL + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + rowH + '" rx="5" fill="' + col + '" fill-opacity="0.78"/>';
      body += '<text x="' + (padL + 10) + '" y="' + (y + 20) + '" fill="#051119" font-size="11" font-weight="800" font-family="ui-monospace, Menlo, monospace">' + n.volumeToMcapVelocity.toFixed(2) + '% vol/mcap</text>';
      body += '<text x="' + (W - padR + 12) + '" y="' + (y + 20) + '" fill="' + col + '" font-size="11.5" font-weight="700" font-family="ui-monospace, Menlo, monospace">' + esc(fmtPct(n.change24hPct)) + ' · ' + esc(fmtUsd(n.marketCapUsd)) + '</text>';
    });

    $("chart-narratives").innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Solana narrative rotation chart">' +
      '<text x="' + padL + '" y="16" fill="#8fa3bf" font-size="10.5" font-weight="700" letter-spacing="0.8" font-family="ui-monospace, Menlo, monospace">24H VOLUME-TO-MCAP VELOCITY (%) · COLOR = 24H PRICE DIRECTION (GREEN UP / RED DOWN)</text>' +
      body + '</svg>';
  }

  function renderNarrativeTable() {
    const nar = STATE.narratives;
    if (!nar) return;
    const rows = (nar.narratives || []).slice();
    const k = STATE.narrativeSortKey;
    const dir = STATE.narrativeSortDir;
    rows.sort(function(a, b) {
      if (k === "name" || k === "rotationSignal") {
        return String(a[k]).localeCompare(String(b[k])) * dir;
      }
      return ((a[k] || 0) - (b[k] || 0)) * dir;
    });

    $("narrative-tbody").innerHTML = rows.map(function(n) {
      const chgCls = n.change24hPct >= 0 ? "pos" : "neg";
      const sigCls =
        n.rotationSignal === "ROTATION_INFLOW" ? "pos" :
        n.rotationSignal === "HIGH_VELOCITY" ? "cyan" :
        n.rotationSignal === "ROTATION_OUTFLOW" ? "neg" : "amber";
      return '<tr>' +
        '<td><strong>' + esc(n.name) + '</strong></td>' +
        '<td class="num">' + esc(fmtUsd(n.marketCapUsd)) + '</td>' +
        '<td class="num ' + chgCls + '"><strong>' + esc(fmtPct(n.change24hPct)) + '</strong></td>' +
        '<td class="num">' + esc(fmtUsd(n.volume24hUsd)) + '</td>' +
        '<td class="num cyan"><strong>' + n.volumeToMcapVelocity.toFixed(2) + '%</strong></td>' +
        '<td class="num">' + n.shareOfTrackedMcapPct.toFixed(1) + '%</td>' +
        '<td><span class="tag ' + sigCls + '">' + esc(n.rotationSignal.replace("_", " ")) + '</span></td>' +
      '</tr>';
    }).join("");
  }

  function renderStoryDesk(story) {
    if (!story) return;
    $("story-md-text").value = story.markdownBrief || "";
    const posts = story.xThread || [];
    $("story-thread-view").innerHTML = posts.map(function(post, idx) {
      return '<article class="tweet-card">' +
        '<p class="tweet-body">' + esc(post) + '</p>' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<span class="mono muted" style="font-size:10.5px">' + post.length + ' chars</span>' +
          '<button class="btn-ghost" type="button" data-copy-post="' + idx + '">Copy Post #' + (idx + 1) + '</button>' +
        '</div>' +
      '</article>';
    }).join("");

    $("story-thread-view").querySelectorAll("button[data-copy-post]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        const i = Number(btn.getAttribute("data-copy-post"));
        copyText(posts[i] || "", "Copied post #" + (i + 1));
      });
    });
  }

  function renderTrendingChips() {
    const list = (STATE.trending && STATE.trending.pools) || [];
    if (!list.length) {
      $("trending-chips").innerHTML = '<span class="muted mono" style="font-size:11.5px">No trending pools loaded yet.</span>';
      return;
    }
    $("trending-chips").innerHTML = list.slice(0, 10).map(function(p) {
      const active = p.address === STATE.activePool ? " active" : "";
      const chgCls = p.priceChange24h >= 0 ? "pos" : "neg";
      return '<button class="chip' + active + '" type="button" data-tpool="' + esc(p.address) + '" data-tmint="' + esc(p.mint || "") + '">' +
        '<span>' + esc(p.symbol || p.name) + '</span>' +
        '<span class="' + chgCls + '">' + esc(fmtPct(p.priceChange24h)) + '</span>' +
      '</button>';
    }).join("");

    $("trending-chips").querySelectorAll("button[data-tpool]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        const pool = btn.getAttribute("data-tpool");
        const mint = btn.getAttribute("data-tmint");
        $("forensics-input").value = pool;
        loadForensics({ pool: pool, mint: mint });
      });
    });
  }

  function renderForensics() {
    const f = STATE.forensics;
    if (!f) return;
    const pool = f.pool || {};
    const h = f.holderConcentration || {};
    const rpc = f.solanaRpc || {};

    STATE.activePool = pool.address || "";
    STATE.activeMint = pool.mint || "";
    renderTrendingChips();

    const riskCls =
      h.riskTier === "DISTRIBUTED" ? "pos" :
      h.riskTier === "MODERATE" ? "cyan" :
      h.riskTier === "CONCENTRATED" ? "amber" :
      h.riskTier === "CRITICAL_WHALE" ? "neg" : "muted";

    const rpcOk = rpc.status === "ok";
    const mintBadge = rpcOk
      ? (rpc.mintAuthorityRevoked ? '<span class="tag pos">Mint Authority: REVOKED</span>' : '<span class="tag neg">Mint Authority: ACTIVE</span>')
      : '<span class="tag">Mint Authority: N/A</span>';
    const freezeBadge = rpcOk
      ? (rpc.freezeAuthorityRevoked ? '<span class="tag pos">Freeze Authority: REVOKED</span>' : '<span class="tag neg">Freeze Authority: ACTIVE</span>')
      : '<span class="tag">Freeze Authority: N/A</span>';

    const qs = "pool=" + encodeURIComponent(pool.address || "") + (pool.mint ? "&mint=" + encodeURIComponent(pool.mint) : "");
    const svgUrl = CFG.publicBaseUrl + "/embed.svg?" + qs;
    const iframeUrl = CFG.publicBaseUrl + "/embed?" + qs + "&theme=" + STATE.embedTheme;
    const iframeCode = '<iframe src="' + iframeUrl + '" width="680" height="440" frameborder="0" style="border-radius:12px;max-width:100%" loading="lazy" title="SolSurvive Live Forensics"></iframe>';
    const mdEmbedCode = "![SolSurvive Live Forensics: " + (pool.name || "Solana Pool") + "](" + svgUrl + ")";

    const holdersRows = (h.holders || []).slice(0, 10).map(function(row) {
      return '<tr>' +
        '<td class="mono">#' + row.rank + '</td>' +
        '<td class="mono">' + esc(row.shortAddress) + '</td>' +
        '<td>' + (row.isLp ? '<span class="tag cyan">LP / Pool</span>' : '<span class="tag amber">Non-LP EOA</span>') + ' <span class="muted" style="font-size:11px">' + esc(row.label) + '</span></td>' +
        '<td class="num"><strong>' + Number(row.percentage).toFixed(2) + '%</strong></td>' +
        '<td class="num">' + esc(fmtUsd(row.valueUsd)) + '</td>' +
      '</tr>';
    }).join("") || '<tr><td colspan="5" class="loading-state">Holder distribution unavailable for this token.</td></tr>';

    const nonLpBar = Math.min(100, Number(h.nonLpTop10Pct || 0));
    const lpBar = Math.min(100 - nonLpBar, Number(h.lpPct || 0));
    const restBar = Math.max(0, 100 - nonLpBar - lpBar);

    $("forensics-content").innerHTML =
      '<div class="two-col" style="margin-bottom:16px">' +
        '<div>' +
          '<h3 style="margin:0 0 8px;font-family:var(--serif);font-size:16px">Live SVG Embed Card Preview (<a href="' + esc("/embed?" + qs + "&theme=" + STATE.embedTheme) + '" target="_blank">Open Standalone Widget ↗</a>)</h3>' +
          '<img class="embed-preview-img" src="' + esc("/embed.svg?" + qs) + '" alt="Live SolSurvive SVG chart card"/>' +
          '<div style="margin-top:12px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="mono muted" style="font-size:11px;font-weight:700">IFRAME EMBED (SUBSTACK / GHOST / BLOGS)</span>' +
              '<div style="display:flex;gap:6px;align-items:center">' +
                '<button class="btn-ghost" id="btn-toggle-theme" type="button">Theme: ' + esc(STATE.embedTheme) + '</button>' +
                '<button class="btn-primary" id="btn-copy-iframe" type="button">Copy &lt;iframe&gt;</button>' +
              '</div>' +
            '</div>' +
            '<div class="snippet-block" id="iframe-snippet">' + esc(iframeCode) + '</div>' +
          '</div>' +
          '<div style="margin-top:12px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="mono muted" style="font-size:11px;font-weight:700">MARKDOWN LIVE SVG IMAGE (GITHUB / NEWSLETTER)</span>' +
              '<button class="btn-ghost" id="btn-copy-svgmd" type="button">Copy Markdown SVG</button>' +
            '</div>' +
            '<div class="snippet-block">' + esc(mdEmbedCode) + '</div>' +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
            '<div>' +
              '<h3 style="margin:0;font-family:var(--serif);font-size:20px">' + esc(pool.name || "Solana Pool") + '</h3>' +
              '<div class="mono muted" style="font-size:11.5px;margin-top:3px">DEX: ' + esc(pool.dexName || pool.dexCategory) + ' · Mint: ' + esc(shortAddr(pool.mint)) + '</div>' +
            '</div>' +
            '<span class="tag ' + riskCls + '">Risk: ' + esc(String(h.riskTier || "UNAVAILABLE").replace("_", " ")) + '</span>' +
          '</div>' +

          '<div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px">' +
            mintBadge + freezeBadge +
            '<span class="tag cyan">' + esc(rpc.tokenProgramLabel || "SPL Token") + '</span>' +
            (rpcOk ? '<span class="tag">Decimals: ' + esc(rpc.decimals) + '</span>' : '') +
            '<span class="tag">Source: ' + esc(f.holdersSource || "coingecko") + '</span>' +
          '</div>' +

          '<div style="background:#080d16;border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px">' +
            '<div class="mono muted" style="font-size:10.5px;margin-bottom:8px">SUPPLY OWNERSHIP DECOMPOSITION (NON-LP WHALES VS LP POOLS)</div>' +
            '<div style="height:14px;border-radius:7px;overflow:hidden;display:flex;background:#131f33">' +
              '<div style="width:' + nonLpBar.toFixed(1) + '%;background:#ff5c7c" title="Non-LP Top 10"></div>' +
              '<div style="width:' + lpBar.toFixed(1) + '%;background:#00d4ff" title="LP / Pools"></div>' +
              '<div style="width:' + restBar.toFixed(1) + '%;background:#14f195" title="Long-Tail / Distributed"></div>' +
            '</div>' +
            '<div class="legend" style="margin-top:9px">' +
              '<span class="legend-item"><span class="swatch" style="background:#ff5c7c"></span>Non-LP Top-10: ' + nonLpBar.toFixed(1) + '%</span>' +
              '<span class="legend-item"><span class="swatch" style="background:#00d4ff"></span>LP / Pools: ' + lpBar.toFixed(1) + '%</span>' +
              '<span class="legend-item"><span class="swatch" style="background:#14f195"></span>Distributed: ' + restBar.toFixed(1) + '%</span>' +
              '<span class="legend-item mono">HHI: ' + Math.round(Number(h.hhi || 0)).toLocaleString("en-US") + '</span>' +
            '</div>' +
          '</div>' +

          '<div class="table-wrap">' +
            '<table>' +
              '<thead><tr><th>Rank</th><th>Address</th><th>Classification</th><th class="num">Supply %</th><th class="num">Value</th></tr></thead>' +
              '<tbody>' + holdersRows + '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</div>';

    $("btn-copy-iframe").addEventListener("click", function() {
      copyText(iframeCode, "Copied <iframe> embed code!");
    });
    $("btn-copy-svgmd").addEventListener("click", function() {
      copyText(mdEmbedCode, "Copied Markdown SVG embed!");
    });
    $("btn-toggle-theme").addEventListener("click", function() {
      STATE.embedTheme = STATE.embedTheme === "dark" ? "light" : "dark";
      renderForensics();
    });
  }

  async function loadForensics(params) {
    $("forensics-content").innerHTML = '<div class="loading-state">Querying live CoinGecko OHLCV, Top Holders &amp; Solana Mainnet RPC…</div>';
    const q = new URLSearchParams();
    if (params.pool) q.set("pool", params.pool);
    if (params.mint) q.set("mint", params.mint);
    if (params.query) q.set("query", params.query);
    try {
      const res = await fetch("/api/forensics?" + q.toString());
      const data = await res.json();
      if (!res.ok || data.error) {
        $("forensics-content").innerHTML = '<div class="loading-state neg">Forensics error: ' + esc(data.error || ("HTTP " + res.status)) + '</div>';
        return;
      }
      STATE.forensics = data;
      renderForensics();
    } catch (err) {
      $("forensics-content").innerHTML = '<div class="loading-state neg">Network error loading forensics: ' + esc(err.message) + '</div>';
    }
  }

  async function loadAll(bustCache) {
    const suffix = bustCache ? "?refresh=1" : "";
    try {
      const results = await Promise.all([
        fetch("/api/survival" + suffix).then(function(r) { return r.json(); }),
        fetch("/api/narratives" + suffix).then(function(r) { return r.json(); }),
        fetch("/api/trending" + suffix).then(function(r) { return r.json(); })
      ]);
      STATE.survival = results[0];
      STATE.narratives = results[1];
      STATE.trending = results[2];

      renderHero();
      renderSurvivalSection();
      renderNarrativeSection();
      renderTrendingChips();

      const firstPool = STATE.trending && STATE.trending.pools && STATE.trending.pools[0];
      if (firstPool && !STATE.forensics) {
        $("forensics-input").value = firstPool.address;
        loadForensics({ pool: firstPool.address, mint: firstPool.mint });
      }
    } catch (err) {
      $("hero-subtitle").textContent = "Error loading live telemetry: " + err.message;
    }
  }

  if (location.hash === "#narratives") activateTab("narratives");
  else if (location.hash === "#forensics") activateTab("forensics");

  loadAll(false);
})();
</script>
</body>
</html>`;
}
