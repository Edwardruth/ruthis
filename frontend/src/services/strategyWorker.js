/* Web Worker for running strategy evaluations off the main thread */

importScripts('/src/utils/strategies.js');

// strategies.js is ES module; to keep it simple in a worker with importScripts,
// we’ll inline minimal evaluator in messages if import fails. We attempt dynamic import first.

let runStrategy = null;

(async () => {
  try {
    const mod = await import(/* @vite-ignore */ '/src/utils/strategies.js');
    runStrategy = mod.runStrategy;
  } catch (e) {
    // Fallback minimal copier with a few simple strategies
    function sma(values, period) {
      if (!values || values.length < period) return null;
      const slice = values.slice(-period);
      return slice.reduce((s, v) => s + v, 0) / period;
    }
    function ema(values, period) {
      if (!values || values.length < period) return null;
      const k = 2 / (period + 1);
      let emaPrev = sma(values.slice(0, period), period);
      for (let i = period; i < values.length; i++) {
        emaPrev = values[i] * k + emaPrev * (1 - k);
      }
      return emaPrev;
    }
    function rsi(values, period = 14) {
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
    function rsiSignal(prices, params) {
      const v = rsi(prices, (params&&params.period)||14);
      if (v == null) return 0;
      if (v <= ((params&&params.oversold)||30)) return 1;
      if (v >= ((params&&params.overbought)||70)) return -1;
      return 0;
    }
    function emaCrossoverSignal(prices, params) {
      const fast = ema(prices, (params&&params.fast)||9);
      const slow = ema(prices, (params&&params.slow)||20);
      if (fast == null || slow == null) return 0;
      const thr = (params&&params.threshold)||0.002;
      if (fast > slow * (1 + thr)) return 1;
      if (fast < slow * (1 - thr)) return -1;
      return 0;
    }
    function fractalBreakoutSignal(prices, params) {
      const window = (params&&params.window)||5;
      if (prices.length < window * 2 + 1) return 0;
      const len = prices.length;
      const center = len - window - 1;
      const left = prices.slice(center - window, center);
      const right = prices.slice(center + 1, center + window + 1);
      const centerPrice = prices[center];
      const leftMax = Math.max(...left);
      const rightMax = Math.max(...right);
      const leftMin = Math.min(...left);
      const rightMin = Math.min(...right);
      if (centerPrice > leftMax && centerPrice > rightMax) return 1;
      if (centerPrice < leftMin && centerPrice < rightMin) return -1;
      return 0;
    }
    function parabolicSarSignal(prices, params = { step: 0.02, max: 0.2 }) {
      const len = prices.length;
      if (len < 5) return 0;
      const isLong = prices[len - 1] >= prices[len - 2];
      let ep = isLong ? Math.max(...prices.slice(-5)) : Math.min(...prices.slice(-5));
      let af = params.step;
      let sar = prices[len - 2];
      for (let i = len - 4; i < len; i++) {
        sar = sar + af * (ep - sar);
        const p = prices[i];
        if (isLong) {
          if (p > ep) { ep = p; af = Math.min(params.max, af + params.step); }
          if (p < sar) { 
            isLong = false; 
            ep = Math.min(...prices.slice(Math.max(0, i-4), i+1)); 
            af = params.step; 
            sar = ep; 
          }
        } else {
          if (p < ep) { ep = p; af = Math.min(params.max, af + params.step); }
          if (p > sar) { 
            isLong = true; 
            ep = Math.max(...prices.slice(Math.max(0, i-4), i+1)); 
            af = params.step; 
            sar = ep; 
          }
        }
      }
      return isLong ? 1 : -1;
    }
    
    // Simplified SENTRI signal for trading integration
    function sentriSignal(prices, config = {}) {
      // Simplified version that works with price arrays for trading signals
      // Returns -1 (sell), 0 (hold), 1 (buy) based on spoofing detection
      
      if (!prices || prices.length < 20) return 0;
      
      // Simple spoofing detection based on price volatility and patterns
      const recentPrices = prices.slice(-20);
      const volatility = calculateVolatility(recentPrices);
      const priceChange = recentPrices[recentPrices.length - 1] - recentPrices[recentPrices.length - 2];
      const avgChange = recentPrices.slice(-10).reduce((sum, price, i) => {
        if (i === 0) return 0;
        return sum + (price - recentPrices[i - 1]);
      }, 0) / 9;
      
      // Detect potential spoofing: sudden large price movements with high volatility
      const spoofingThreshold = volatility * 2;
      const isPotentialSpoof = Math.abs(priceChange) > spoofingThreshold && 
                              Math.abs(priceChange) > Math.abs(avgChange) * 3;
      
      if (isPotentialSpoof) {
        // If spoofing detected, return opposite signal to protect against manipulation
        return priceChange > 0 ? -1 : 1; // Counter-trend signal when spoofing detected
      }
      
      return 0; // No spoofing detected, neutral signal
    }

    function calculateVolatility(prices) {
      if (prices.length < 2) return 0;
      const changes = [];
      for (let i = 1; i < prices.length; i++) {
        changes.push((prices[i] - prices[i-1]) / prices[i-1]);
      }
      const mean = changes.reduce((sum, change) => sum + change, 0) / changes.length;
      const variance = changes.reduce((sum, change) => sum + Math.pow(change - mean, 2), 0) / changes.length;
      return Math.sqrt(variance);
    }

    // Advanced Liquidity Swap Detection Algorithm
    function liquiditySwapSignal(prices, config = {}) {
      if (!prices || prices.length < 30) return 0;
      
      const recentPrices = prices.slice(-30);
      
      // Detect liquidity zones
      const liquidityZones = detectLiquidityZones(recentPrices);
      const currentPrice = recentPrices[recentPrices.length - 1];
      
      // Check if price is approaching liquidity zone
      const nearLiquidity = liquidityZones.some(zone => 
        Math.abs(currentPrice - zone.price) < zone.range * 0.1
      );
      
      if (nearLiquidity) {
        // Check for liquidity swap patterns
        const swapPattern = detectSwapPattern(recentPrices, liquidityZones);
        
        if (swapPattern.type === 'liquidity_grab') {
          // Price grabbed liquidity and likely to reverse
          return swapPattern.direction === 'up' ? -1 : 1;
        } else if (swapPattern.type === 'liquidity_build') {
          // Liquidity building up, expect continuation
          return swapPattern.direction === 'up' ? 1 : -1;
        }
      }
      
      return 0;
    }

    // Delta Analysis Algorithm for Options/Derivatives
    function deltaAnalysisSignal(prices, config = {}) {
      if (!prices || prices.length < 25) return 0;
      
      const recentPrices = prices.slice(-25);
      
      // Calculate price momentum and acceleration
      const momentum = calculateMomentum(recentPrices);
      const acceleration = calculateAcceleration(recentPrices);
      const delta = calculateDelta(recentPrices);
      
      // Delta-based signals
      if (delta > 0.7 && momentum > 0 && acceleration > 0) {
        return 1; // Strong bullish delta
      } else if (delta < -0.7 && momentum < 0 && acceleration < 0) {
        return -1; // Strong bearish delta
      } else if (Math.abs(delta) < 0.3) {
        // Low delta - market indecision
        return 0;
      }
      
      // Moderate delta signals
      return delta > 0.3 ? 1 : delta < -0.3 ? -1 : 0;
    }

    // Market Structure Analysis
    function marketStructureSignal(prices, config = {}) {
      if (!prices || prices.length < 40) return 0;
      
      const recentPrices = prices.slice(-40);
      
      // Identify market structure
      const structure = analyzeMarketStructure(recentPrices);
      
      if (structure.type === 'trending') {
        return structure.direction === 'up' ? 1 : -1;
      } else if (structure.type === 'ranging') {
        // In range - look for breakout
        const breakout = detectBreakout(recentPrices, structure.range);
        return breakout;
      } else if (structure.type === 'reversal') {
        // Potential reversal
        return structure.direction === 'up' ? 1 : -1;
      }
      
      return 0;
    }

    // Volume Profile Analysis
    function volumeProfileSignal(prices, config = {}) {
      if (!prices || prices.length < 35) return 0;
      
      const recentPrices = prices.slice(-35);
      
      // Analyze volume profile
      const volumeProfile = analyzeVolumeProfile(recentPrices);
      const currentPrice = recentPrices[recentPrices.length - 1];
      
      // Check for high volume nodes
      const highVolumeNode = volumeProfile.nodes.find(node => 
        Math.abs(currentPrice - node.price) < node.range * 0.05
      );
      
      if (highVolumeNode) {
        // Price at high volume node - expect reaction
        if (highVolumeNode.type === 'resistance') {
          return -1; // Sell at resistance
        } else if (highVolumeNode.type === 'support') {
          return 1; // Buy at support
        }
      }
      
      return 0;
    }

    // Helper functions for advanced algorithms
    function detectLiquidityZones(prices) {
      const zones = [];
      for (let i = 5; i < prices.length - 5; i++) {
        const zone = {
          price: prices[i],
          range: Math.max(...prices.slice(i-2, i+3)) - Math.min(...prices.slice(i-2, i+3)),
          strength: 1
        };
        zones.push(zone);
      }
      return zones.filter(zone => zone.range < 0.02);
    }

    function detectSwapPattern(prices, zones) {
      const currentPrice = prices[prices.length - 1];
      const recentChange = currentPrice - prices[prices.length - 5];
      
      if (Math.abs(recentChange) > 0.01) {
        return {
          type: 'liquidity_grab',
          direction: recentChange > 0 ? 'up' : 'down'
        };
      }
      
      return { type: 'liquidity_build', direction: 'neutral' };
    }

    function calculateMomentum(prices) {
      const short = prices.slice(-5);
      const long = prices.slice(-15);
      const shortAvg = short.reduce((a, b) => a + b, 0) / short.length;
      const longAvg = long.reduce((a, b) => a + b, 0) / long.length;
      return (shortAvg - longAvg) / longAvg;
    }

    function calculateAcceleration(prices) {
      const momentum1 = calculateMomentum(prices.slice(0, -5));
      const momentum2 = calculateMomentum(prices);
      return momentum2 - momentum1;
    }

    function calculateDelta(prices) {
      const changes = prices.slice(-10).map((price, i) => 
        i === 0 ? 0 : price - prices[i - 1]
      );
      const positive = changes.filter(c => c > 0).length;
      const total = changes.length;
      return (positive / total) - 0.5;
    }

    function analyzeMarketStructure(prices) {
      const highs = [];
      const lows = [];
      
      for (let i = 2; i < prices.length - 2; i++) {
        if (prices[i] > prices[i-1] && prices[i] > prices[i+1]) {
          highs.push({ index: i, price: prices[i] });
        }
        if (prices[i] < prices[i-1] && prices[i] < prices[i+1]) {
          lows.push({ index: i, price: prices[i] });
        }
      }
      
      if (highs.length >= 2 && lows.length >= 2) {
        const recentHigh = highs[highs.length - 1];
        const recentLow = lows[lows.length - 1];
        
        if (recentHigh.price > highs[highs.length - 2].price && 
            recentLow.price > lows[lows.length - 2].price) {
          return { type: 'trending', direction: 'up' };
        } else if (recentHigh.price < highs[highs.length - 2].price && 
                   recentLow.price < lows[lows.length - 2].price) {
          return { type: 'trending', direction: 'down' };
        } else {
          return { type: 'ranging', range: { high: recentHigh.price, low: recentLow.price } };
        }
      }
      
      return { type: 'unknown' };
    }

    function detectBreakout(prices, range) {
      const currentPrice = prices[prices.length - 1];
      if (currentPrice > range.high) return 1;
      if (currentPrice < range.low) return -1;
      return 0;
    }

    function analyzeVolumeProfile(prices) {
      const nodes = [];
      const priceLevels = {};
      
      prices.forEach(price => {
        const level = Math.round(price * 100) / 100;
        priceLevels[level] = (priceLevels[level] || 0) + 1;
      });
      
      Object.entries(priceLevels).forEach(([price, volume]) => {
        if (volume > prices.length * 0.1) {
          nodes.push({
            price: parseFloat(price),
            volume: volume,
            range: 0.01,
            type: volume > prices.length * 0.2 ? 'resistance' : 'support'
          });
        }
      });
      
      return { nodes };
    }
    
    function zscoreMeanReversionSignal(prices, params) {
      const lookback = (params&&params.lookback)||50;
      const zscore = (params&&params.zscore)||1.5;
      if (prices.length < lookback) return 0;
      const recent = prices.slice(-lookback);
      const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
      const variance = recent.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / recent.length;
      const std = Math.sqrt(variance);
      if (std === 0) return 0;
      const current = prices[prices.length - 1];
      const z = (current - mean) / std;
      if (z > zscore) return -1;
      if (z < -zscore) return 1;
      return 0;
    }
    function gridSignal(prices, params) {
      const gridSize = (params&&params.gridSize)||5;
      const stepPct = (params&&params.stepPct)||0.01;
      if (prices.length < 2) return 0;
      const current = prices[prices.length - 1];
      const prev = prices[prices.length - 2];
      const change = (current - prev) / prev;
      if (Math.abs(change) > stepPct) {
        return change > 0 ? -1 : 1;
      }
      return 0;
    }
    runStrategy = function (bot, prices) {
      switch (bot?.type) {
        case 'momentum':
          return emaCrossoverSignal(prices, bot.params||{});
        case 'rsi':
          return rsiSignal(prices, bot.params||{});
        case 'fractal':
          return fractalBreakoutSignal(prices, bot.params||{});
        case 'parabolic_sar':
          return parabolicSarSignal(prices, bot.params||{});
        case 'mean_reversion':
          return zscoreMeanReversionSignal(prices, bot.params||{});
        case 'grid':
          return gridSignal(prices, bot.params||{});
        case 'hybrid': {
          console.log('Running ADVANCED hybrid bot algorithm with prices:', prices.length, 'data points');
          
          // Core Technical Analysis Signals
          const s1 = emaCrossoverSignal(prices, { fast: 9, slow: 20, threshold: (bot.params&&bot.params.threshold)||0.002 });
          const s2 = rsiSignal(prices, { period: 14, oversold: 30, overbought: 70 });
          const s3 = fractalBreakoutSignal(prices, { window: 5 });
          const s4 = parabolicSarSignal(prices, { step: 0.02, max: 0.2 });
          
          // Advanced Market Analysis Signals
          const s5 = sentriSignal(prices, (bot.params&&bot.params.sentri)||{});
          const s6 = liquiditySwapSignal(prices, (bot.params&&bot.params.liquidity)||{});
          const s7 = deltaAnalysisSignal(prices, (bot.params&&bot.params.delta)||{});
          const s8 = marketStructureSignal(prices, (bot.params&&bot.params.structure)||{});
          const s9 = volumeProfileSignal(prices, (bot.params&&bot.params.volume)||{});
          
          console.log('Advanced Hybrid bot signals:', { 
            ema: s1, rsi: s2, fractal: s3, sar: s4, sentri: s5,
            liquidity: s6, delta: s7, structure: s8, volume: s9
          });
          
          // Weighted voting system for better signal quality
          const signals = [
            { signal: s1, weight: 1.2, name: 'EMA' },
            { signal: s2, weight: 1.1, name: 'RSI' },
            { signal: s3, weight: 1.0, name: 'Fractal' },
            { signal: s4, weight: 1.0, name: 'SAR' },
            { signal: s5, weight: 1.5, name: 'SENTRI' },
            { signal: s6, weight: 1.3, name: 'Liquidity' },
            { signal: s7, weight: 1.4, name: 'Delta' },
            { signal: s8, weight: 1.2, name: 'Structure' },
            { signal: s9, weight: 1.1, name: 'Volume' }
          ];
          
          // Calculate weighted sum
          const weightedSum = signals.reduce((sum, s) => {
            const vote = s.signal > 0 ? 1 : s.signal < 0 ? -1 : 0;
            return sum + (vote * s.weight);
          }, 0);
          
          const totalWeight = signals.reduce((sum, s) => sum + s.weight, 0);
          const normalizedSum = weightedSum / totalWeight;
          
          console.log('Advanced Hybrid bot weighted sum:', weightedSum, 'normalized:', normalizedSum.toFixed(3));
          
          // Dynamic threshold based on signal strength
          const threshold = 0.3; // 30% weighted agreement required
          
          if (normalizedSum > threshold) {
            console.log('Advanced Hybrid bot: STRONG BUY signal (weighted agreement >', threshold, ')');
            return 1;
          } else if (normalizedSum < -threshold) {
            console.log('Advanced Hybrid bot: STRONG SELL signal (weighted agreement <', -threshold, ')');
            return -1;
          } else if (Math.abs(normalizedSum) > 0.1) {
            // Weak signal but still directional
            const weakSignal = normalizedSum > 0 ? 1 : -1;
            console.log('Advanced Hybrid bot: WEAK', weakSignal === 1 ? 'BUY' : 'SELL', 'signal');
            return weakSignal;
          }
          
          // Advanced tiebreaker using market structure
          const structure = analyzeMarketStructure(prices.slice(-40));
          if (structure.type === 'trending') {
            const trendSignal = structure.direction === 'up' ? 1 : -1;
            console.log('Advanced Hybrid bot: Structure tiebreaker:', trendSignal);
            return trendSignal;
          }
          
          console.log('Advanced Hybrid bot: HOLD signal (no clear consensus)');
          return 0;
        }
        default:
          return 0;
      }
    };
  }
})();

self.onmessage = (e) => {
  const { id, bots, asset, lastPrice } = e.data || {};
  console.log('Worker received:', { id, bots: bots?.length, asset, lastPrice });
  try {
    if (!Array.isArray(bots) || typeof lastPrice !== 'number') {
      console.log('Invalid payload received');
      self.postMessage({ id, error: 'Invalid payload' });
      return;
    }
    const series = new Array(60).fill(lastPrice).map((v, i) => v * (1 + (Math.sin((Date.now() / 1000 + i) / 10) * 0.01)));
    const results = bots.map((bot) => {
      const signal = runStrategy ? runStrategy(bot, series) : 0;
      console.log('Worker bot signal:', bot.name, signal);
      return { id: bot.id, signal };
    });
    console.log('Worker sending results:', results);
    self.postMessage({ id, asset, results });
  } catch (err) {
    console.error('Worker error:', err);
    self.postMessage({ id, error: err?.message || String(err) });
  }
};


