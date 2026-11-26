import type { CompanyProfile, OhlcvBar } from "./types";

// Deterministic seeded pseudo-random generator (mulberry32) so that a
// simulated dataset for a given ticker is stable across requests. This is
// only ever used as a last-resort fallback when every live data provider
// is unreachable, so the full analytical pipeline can still be
// demonstrated end-to-end without ever crashing the application.
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(31, h) + str.charCodeAt(i);
    h |= 0;
  }
  return h;
}

export function generateSyntheticBars(ticker: string, days: number, startPrice = 100): OhlcvBar[] {
  const rng = mulberry32(hashSeed(ticker.toUpperCase()));
  const bars: OhlcvBar[] = [];
  let price = startPrice * (0.5 + rng() * 1.5);
  const drift = 0.0002 + (rng() - 0.5) * 0.0004;
  let vol = 0.012 + rng() * 0.01;

  const today = new Date();
  const dates: Date[] = [];
  const cursor = new Date(today);
  while (dates.length < days) {
    cursor.setDate(cursor.getDate() - 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) dates.push(new Date(cursor));
  }
  dates.reverse();

  for (let i = 0; i < dates.length; i++) {
    // GARCH-like volatility clustering via a simple stochastic vol process.
    vol = Math.max(0.005, vol * 0.97 + 0.03 * (0.012 + rng() * 0.01));
    // Occasional jump/shock to emulate real market events.
    const shock = rng() < 0.01 ? (rng() < 0.5 ? -1 : 1) * (0.05 + rng() * 0.08) : 0;
    const z = normalRandom(rng);
    const ret = drift + vol * z + shock;
    const open = price;
    price = Math.max(0.01, price * Math.exp(ret));
    const high = Math.max(open, price) * (1 + rng() * 0.006);
    const low = Math.min(open, price) * (1 - rng() * 0.006);
    const volume = Math.round(500000 + rng() * 4000000 * (1 + Math.abs(shock) * 10));
    bars.push({
      date: dates[i].toISOString().slice(0, 10),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(price),
      adjClose: round(price),
      volume,
    });
  }
  return bars;
}

function normalRandom(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function round(v: number) {
  return Math.round(v * 100) / 100;
}

export function generateSyntheticProfile(ticker: string): CompanyProfile {
  const rng = mulberry32(hashSeed(ticker.toUpperCase()));
  return {
    ticker: ticker.toUpperCase(),
    name: `${ticker.toUpperCase()} (Simulated Series)`,
    exchange: "SIMULATED",
    currency: "USD",
    country: "N/A",
    sector: "Unknown",
    industry: "Unknown",
    marketCap: Math.round(1e9 + rng() * 5e10),
    assetType: "EQUITY",
  };
}
