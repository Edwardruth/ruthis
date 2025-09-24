/*
  Lightweight bot signal worker: computes EMA, RSI, and a simple signal.
  Message format:
  { type: 'calc', asset: string, history: number[], price: number }
  Response:
  { type: 'signal', asset, signal: -1|0|1, confidence: number, price: number, updatedAt: number }
*/

function ema(values, period) {
  if (!values || values.length < period) return null;
  const k = 2 / (period + 1);
  let e = values[values.length - period];
  for (let i = values.length - period + 1; i < values.length; i++) {
    e = values[i] * k + e * (1 - k);
  }
  return e;
}

function rsi(values, period = 14) {
  if (!values || values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gains += diff; else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

self.onmessage = (ev) => {
  try {
    const msg = ev.data || {};
    if (msg.type !== 'calc') return;
    const { asset, history, price } = msg;
    if (!Array.isArray(history) || history.length < 30) return;

    const emaFast = ema(history, 12);
    const emaSlow = ema(history, 26);
    if (emaFast == null || emaSlow == null) return;

    const momentum = emaFast - emaSlow;
    const rsi14 = rsi(history, 14);

    let liveSignal = 0;
    if (momentum > 0 && (rsi14 == null || rsi14 < 70)) liveSignal = 1;
    else if (momentum < 0 && (rsi14 == null || rsi14 > 30)) liveSignal = -1;
    const confidence = Math.min(100, Math.round(Math.abs(momentum) * 1000));

    self.postMessage({
      type: 'signal',
      asset,
      signal: liveSignal,
      confidence,
      price,
      updatedAt: Date.now(),
    });
  } catch (e) {
    // swallow
  }
};


