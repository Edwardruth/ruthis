// small, dependency-free indicator helpers and strategy evaluators
// import { sentriSignal } from './AdvancedSentriV2.jsx';

export function sma(values, period) {
  if (!values || values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((s, v) => s + v, 0) / period;
}

export function ema(values, period) {
  if (!values || values.length < period) return null;
  const k = 2 / (period + 1);
  let emaPrev = sma(values.slice(0, period), period);
  for (let i = period; i < values.length; i++) {
    emaPrev = values[i] * k + emaPrev * (1 - k);
  }
  return emaPrev;
}

export function rsi(values, period = 14) {
  if (!values || values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gains += diff; else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

// Strategy evaluators return -1 (sell), 0 (hold), 1 (buy)
export function emaCrossoverSignal(prices, params = { fast: 9, slow: 20 }) {
  const fast = ema(prices, params.fast);
  const slow = ema(prices, params.slow);
  if (fast == null || slow == null) return 0;
  if (fast > slow * (1 + (params.threshold || 0))) return 1;
  if (fast < slow * (1 - (params.threshold || 0))) return -1;
  return 0;
}

export function zscoreMeanReversionSignal(prices, params = { lookback: 50, z: 1.5 }) {
  if (!prices || prices.length < params.lookback + 1) return 0;
  const slice = prices.slice(-params.lookback);
  const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
  const std = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length);
  const last = prices[prices.length - 1];
  const z = std === 0 ? 0 : (last - mean) / std;
  if (z > params.z) return -1; // sell (price high)
  if (z < -params.z) return 1; // buy (price low)
  return 0;
}

export function gridSignal(prices, params = { gridSize: 5, stepPct: 0.01 }) {
  // grid uses discrete levels; simple heuristic: if price moved > stepPct since last trade, flip signal
  // This function is a placeholder � implement based on stored grid state per bot
  return 0;
}

// --- Additional indicators/strategies ---
export function rsiSignal(prices, params = { period: 14, oversold: 30, overbought: 70 }) {
  const value = rsi(prices, params.period || 14);
  if (value == null) return 0;
  if (value <= (params.oversold ?? 30)) return 1;
  if (value >= (params.overbought ?? 70)) return -1;
  return 0;
}

// Fractal breakout: compare last price to recent min/max windows
export function fractalBreakoutSignal(prices, params = { window: 5 }) {
  const w = Math.max(3, params.window || 5);
  if (!prices || prices.length < w + 2) return 0;
  const slice = prices.slice(-w);
  const last = prices[prices.length - 1];
  const hi = Math.max(...slice);
  const lo = Math.min(...slice);
  if (last > hi) return 1;
  if (last < lo) return -1;
  return 0;
}

// Parabolic SAR (very simplified): track trend using acceleration factor on extremes
export function parabolicSarSignal(prices, params = { step: 0.02, max: 0.2 }) {
  const len = prices?.length || 0;
  if (len < 5) return 0;
  const step = params.step ?? 0.02;
  const max = params.max ?? 0.2;
  let isLong = prices[len - 1] >= prices[len - 2];
  let ep = isLong ? Math.max(...prices.slice(-5)) : Math.min(...prices.slice(-5));
  let af = step;
  let sar = prices[len - 2];
  // iterate a small tail to determine side
  for (let i = len - 4; i < len; i++) {
    sar = sar + af * (ep - sar);
    const p = prices[i];
    if (isLong) {
      if (p > ep) { ep = p; af = Math.min(max, af + step); }
      if (p < sar) { isLong = false; ep = Math.min(...prices.slice(i - 4, i + 1)); af = step; sar = ep; }
    } else {
      if (p < ep) { ep = p; af = Math.min(max, af + step); }
      if (p > sar) { isLong = true; ep = Math.max(...prices.slice(i - 4, i + 1)); af = step; sar = ep; }
    }
  }
  // signal is the current side implied by SAR flip tendency
  return isLong ? 1 : -1;
}

export function runStrategy(bot, prices) {
  switch (bot.type) {
    case "momentum":
      return emaCrossoverSignal(prices, { fast: bot.params?.fast || 9, slow: bot.params?.slow || 20, threshold: bot.params?.threshold || 0.002 });
    case "mean_reversion":
      return zscoreMeanReversionSignal(prices, { lookback: bot.params?.lookback || 50, z: bot.params?.zscore || 1.5 });
    case "grid":
      return gridSignal(prices, bot.params || {});
    case "rsi":
      return rsiSignal(prices, bot.params || {});
    case "fractal":
      return fractalBreakoutSignal(prices, bot.params || {});
    case "parabolic_sar":
      return parabolicSarSignal(prices, bot.params || {});
    case "hybrid": {
      // Majority voting among five signals (including SENTRI spoofing detection)
      const s1 = emaCrossoverSignal(prices, { fast: 9, slow: 20, threshold: bot.params?.threshold || 0.002 });
      const s2 = rsiSignal(prices, { period: 14, oversold: 30, overbought: 70 });
      const s3 = fractalBreakoutSignal(prices, { window: 5 });
      const s4 = parabolicSarSignal(prices, { step: 0.02, max: 0.2 });
      // const s5 = sentriSignal(prices, bot.params?.sentri || {});
      const s5 = 0; // Placeholder for sentriSignal
      const votes = [s1, s2, s3, s4, s5];
      const sum = votes.reduce((a, b) => a + (b > 0 ? 1 : b < 0 ? -1 : 0), 0);
      if (sum > 2) return 1; // at least 3 buys (increased threshold for 5 signals)
      if (sum < -2) return -1; // at least 3 sells (increased threshold for 5 signals)
      // Tiebreaker: recent momentum direction
      if (prices && prices.length >= 2) {
        const d = prices[prices.length - 1] - prices[prices.length - 2];
        if (d !== 0) return d > 0 ? 1 : -1;
      }
      return 0;
    }
    default:
      return 0;
  }
}