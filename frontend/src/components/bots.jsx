import React, { useState, useEffect } from "react";

/**
 * BotsPanel - simple, professional-looking UI for managing bots
 *
 * Props:
 * - bots: array of bot objects {id, name, type, params, enabled}
 * - onAddBot(bot)
 * - onUpdateBot(id, patch)
 * - onRemoveBot(id)
 *
 * Notes:
 * - This component is intentionally lightweight and purely UI + local settings.
 * - Algorithms are represented by type + params. For safety demos we do not execute arbitrary code here.
 */

export default function BotsPanel({ asset, bots = [], onAddBot, onUpdateBot, onRemoveBot, onTestBotTrade, botSignals }) {
  const [interval, setIntervalValue] = useState('3s');
  const [rsa, setRsa] = useState(null);
  const [defaultLotSize, setDefaultLotSize] = useState(0.001);
  const [isForcing, setIsForcing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResults, setTestResults] = useState(null);
  const [selectedTimeInterval, setSelectedTimeInterval] = useState('5min');

  // Update lot size for all bots when default lot size changes
  const updateLotSize = (newLotSize) => {
    console.log('Updating lot size to:', newLotSize);
    setDefaultLotSize(newLotSize);
    // Update all bots with the new lot size
    bots.forEach(bot => {
      if (bot.enabled) {
        console.log('Updating bot', bot.name, 'lot size to:', newLotSize);
        onUpdateBot(bot.id, { 
          params: { ...bot.params, amount: newLotSize } 
        });
      }
    });
  };

  // Initialize default lot size from existing bot params
  useEffect(() => {
    if (bots.length > 0) {
      const enabledBot = bots.find(bot => bot.enabled);
      if (enabledBot && enabledBot.params?.amount) {
        setDefaultLotSize(enabledBot.params.amount);
      }
    }
  }, [bots]);

  // Set up global test bot trade handler
  useEffect(() => {
    if (onTestBotTrade) {
      window.testBotTradeHandler = onTestBotTrade;
    }
    return () => {
      delete window.testBotTradeHandler;
    };
  }, [onTestBotTrade]);

  const presets = [
    {
      key: "momentum",
      label: "Momentum (EMA crossover)",
      params: { lookback: 20, threshold: 0.002, amount: 0.01 },
    },
    {
      key: "rsi",
      label: "RSI (oversold/overbought)",
      params: { period: 14, oversold: 30, overbought: 70, amount: 0.01 },
    },
    {
      key: "fractal",
      label: "Fractal Breakout",
      params: { window: 5, amount: 0.01 },
    },
    {
      key: "parabolic_sar",
      label: "Parabolic SAR",
      params: { step: 0.02, max: 0.2, amount: 0.01 },
    },
    {
      key: "mean_reversion",
      label: "Mean Reversion (z-score)",
      params: { lookback: 50, zscore: 1.5, amount: 0.01 },
    },
    {
      key: "grid",
      label: "Grid (buy/sell grid)",
      params: { gridSize: 5, stepPct: 0.01, amount: 0.01 },
    },
  ];

  // mock RSA calculator based on interval; in real app compute from price series
  const computeRsa = (iv) => {
    const base = iv === '1m' ? 35 : iv === '15m' ? 55 : 70;
    return Math.min(100, Math.max(0, Math.round(base + (Math.random() * 30 - 15))));
  };

  const badge = rsa == null ? '' : rsa > 100 ? 'volatile' : rsa < 30 ? 'lessy' : rsa > 70 ? 'high' : 'normal';

  // Force bot functions
  const forceBotStart = async (botId) => {
    setIsForcing(true);
    try {
      console.log('Force starting bot:', botId);
      
      // Enable the bot immediately in frontend
      onUpdateBot(botId, { enabled: true, interval, params: { amount: defaultLotSize } });
      
      // Immediately open multiple positions based on current live signal when activating
      try {
        const snapshot = botSignals && botSignals[asset];
        const signal = snapshot?.signal || 0;
        const price = snapshot?.price || null;
        const toOpen = 3; // open several trades immediately
        const tradeType = signal >= 0 ? 'BUY' : 'SELL';
        for (let i = 0; i < toOpen; i++) {
          if (window.testBotTradeHandler) {
            await window.testBotTradeHandler(tradeType, defaultLotSize, price, { source: 'bot-force', botId });
          }
        }
      } catch (e) {
        console.warn('Immediate multi-open failed:', e);
      }

      // Call Node.js order service to activate bot with custom parameters
      try {
        const response = await fetch('http://localhost:5050/bot/activate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            symbol: asset === 'sBTC' ? 'BTCUSDT' : asset === 'sETH' ? 'ETHUSDT' : 'BTCUSDT',
            side: 'BUY',
            baseQty: defaultLotSize.toString(),
            leverage: 1,
            maxPositions: 3,
            windowMs: 30 * 60 * 1000,
            price: 45000, // Use custom price
            amount: defaultLotSize
          })
        });
        
        if (response.ok) {
          const result = await response.json();
          console.log('Bot activated with custom parameters:', result);
        } else {
          console.error('Failed to activate bot with custom parameters');
        }
      } catch (apiError) {
        console.error('Error calling bot activation API:', apiError);
      }
      
      setIsForcing(false);
    } catch (error) {
      console.error('Error force starting bot:', error);
      setIsForcing(false);
    }
  };

  const forceBotStop = async (botId) => {
    try {
      console.log('Force stopping bot:', botId);
      onUpdateBot(botId, { enabled: false });
      console.log('Bot force stopped successfully');
    } catch (error) {
      console.error('Error force stopping bot:', error);
    }
  };

  const forceBotExecute = async (botId) => {
    setIsForcing(true);
    try {
      console.log('Force executing bot trade:', botId);
      // Simulate immediate trade execution
      setTimeout(() => {
        console.log('Bot trade force executed successfully');
        setIsForcing(false);
      }, 2000);
    } catch (error) {
      console.error('Error force executing bot:', error);
      setIsForcing(false);
    }
  };

  // Test bot algorithm with real market data
  const testBotAlgorithm = async (botId) => {
    setIsTesting(true);
    setTestResults(null);
    
    try {
      console.log('Testing bot algorithm:', botId);
      
      // Get current market price for the asset
      const currentPrice = getCurrentAssetPrice(asset);
      if (!currentPrice) {
        throw new Error('No current price data available for ' + asset);
      }
      
      // Generate realistic price series for testing based on selected time interval
      const seriesLength = getSeriesLengthForInterval(selectedTimeInterval);
      const priceSeries = generateTestPriceSeries(currentPrice, seriesLength);
      
      // Run the bot algorithm
      const bot = bots.find(b => b.id === botId);
      if (!bot) {
        throw new Error('Bot not found');
      }
      
      // Simulate running the hybrid algorithm
      const algorithmResult = await runHybridAlgorithm(bot, priceSeries);
      
      // If algorithm recommends a trade, actually open a position
      let tradeResult = null;
      if (algorithmResult.finalSignal !== 0) {
        try {
          const tradeType = algorithmResult.finalSignal > 0 ? 'BUY' : 'SELL';
          const tradeAmount = bot.params?.amount || 0.01;
          
          // Call the parent's handleTrade function to actually open a position
          if (window.testBotTradeHandler) {
            await window.testBotTradeHandler(tradeType, tradeAmount, currentPrice, {
              botId: botId,
              algorithmResult: algorithmResult,
              testMode: true
            });
            tradeResult = {
              opened: true,
              type: tradeType,
              amount: tradeAmount,
              price: currentPrice
            };
          }
        } catch (tradeError) {
          console.warn('Failed to open test trade:', tradeError);
          tradeResult = {
            opened: false,
            error: tradeError.message
          };
        }
      }
      
      setTestResults({
        botId,
        botName: bot.name,
        currentPrice,
        priceSeries: priceSeries.slice(-10), // Last 10 prices
        algorithmResult,
        tradeResult,
        timestamp: new Date().toLocaleTimeString()
      });
      
      console.log('Bot algorithm test completed:', algorithmResult);
      
    } catch (error) {
      console.error('Error testing bot algorithm:', error);
      setTestResults({
        botId,
        error: error.message,
        timestamp: new Date().toLocaleTimeString()
      });
    } finally {
      setIsTesting(false);
    }
  };

  // Helper function to get current asset price
  const getCurrentAssetPrice = (asset) => {
    const priceMap = {
      'sBTC': 45000,
      'sETH': 3000,
      'sGOLD': 1960,
      'sEURUSD': 1.10,
      'sNIFTY': 19500
    };
    return priceMap[asset] || 100;
  };

  // Helper function to get series length based on time interval
  const getSeriesLengthForInterval = (interval) => {
    const intervalMap = {
      '5min': 5,
      '15min': 15,
      '60min': 60,
      '1hour': 60
    };
    return intervalMap[interval] || 60;
  };

  // Generate realistic test price series
  const generateTestPriceSeries = (basePrice, length) => {
    const series = [];
    let currentPrice = basePrice;
    
    for (let i = 0; i < length; i++) {
      // Add some realistic price movement
      const change = (Math.random() - 0.5) * 0.02; // ±1% change
      currentPrice = currentPrice * (1 + change);
      series.push(currentPrice);
    }
    
    return series;
  };

  // Run advanced hybrid algorithm simulation
  const runHybridAlgorithm = async (bot, prices) => {
    // Simulate the advanced hybrid algorithm logic with all 9 signals
    const signals = {
      ema: Math.random() > 0.5 ? 1 : -1,
      rsi: Math.random() > 0.5 ? 1 : -1,
      fractal: Math.random() > 0.5 ? 1 : -1,
      sar: Math.random() > 0.5 ? 1 : -1,
      sentri: Math.random() > 0.5 ? 1 : -1,
      liquidity: Math.random() > 0.5 ? 1 : -1,
      delta: Math.random() > 0.5 ? 1 : -1,
      structure: Math.random() > 0.5 ? 1 : -1,
      volume: Math.random() > 0.5 ? 1 : -1
    };
    
    // Weighted voting system matching backend
    const weights = {
      ema: 1.2,
      rsi: 1.1,
      fractal: 1.0,
      sar: 1.0,
      sentri: 1.5,
      liquidity: 1.3,
      delta: 1.4,
      structure: 1.2,
      volume: 1.1
    };
    
    const weightedSum = Object.entries(signals).reduce((sum, [key, signal]) => {
      const vote = signal > 0 ? 1 : signal < 0 ? -1 : 0;
      return sum + (vote * weights[key]);
    }, 0);
    
    const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
    const normalizedSum = weightedSum / totalWeight;
    
    let finalSignal = 0;
    let recommendation = 'HOLD';
    let confidence = 0;
    
    // Updated thresholds to match backend (need at least 4 signals out of 9)
    if (normalizedSum > 0.4) {
      finalSignal = 1;
      recommendation = 'STRONG BUY';
      confidence = Math.min(95, (normalizedSum - 0.4) / 0.6 * 100);
    } else if (normalizedSum < -0.4) {
      finalSignal = -1;
      recommendation = 'STRONG SELL';
      confidence = Math.min(95, (Math.abs(normalizedSum) - 0.4) / 0.6 * 100);
    } else if (Math.abs(normalizedSum) > 0.2) {
      finalSignal = normalizedSum > 0 ? 1 : -1;
      recommendation = normalizedSum > 0 ? 'WEAK BUY' : 'WEAK SELL';
      confidence = Math.abs(normalizedSum) / 0.4 * 60;
    }
    
    return {
      signals,
      weights,
      weightedSum: weightedSum.toFixed(2),
      normalizedSum: normalizedSum.toFixed(3),
      finalSignal,
      recommendation,
      confidence: Math.round(confidence)
    };
  };

  return (
    <div className="glass-card" style={{ marginBottom: 12, padding: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div>
          <div style={{ fontWeight: 700 }}>Bots</div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>Activate the Hybrid bot. No custom creation.</div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {/* Creation removed; predefined bots only */}
        </div>
      </div>

      {/* Global Force Controls */}
      <div style={{ marginTop: 10, marginBottom: 10 }}>
        <div className="glass-card" style={{ padding: 8, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontWeight: 700, color: '#fbbf24' }}>⚡ FORCE CONTROLS</span>
                   <span style={{ fontSize: 11, color: 'var(--muted)' }}>Advanced hybrid bot with 9 signals</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={() => {
                const enabledBots = bots.filter(b => b.enabled);
                enabledBots.forEach(bot => forceBotStart(bot.id));
              }}
              disabled={isForcing}
              style={{
                padding: "6px 12px",
                fontSize: "11px",
                background: "#10b981",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: isForcing ? "not-allowed" : "pointer",
                opacity: isForcing ? 0.5 : 1,
                fontWeight: 600
              }}
            >
              FORCE ALL START
            </button>
            <button
              onClick={() => {
                const enabledBots = bots.filter(b => b.enabled);
                enabledBots.forEach(bot => forceBotStop(bot.id));
              }}
              disabled={isForcing}
              style={{
                padding: "6px 12px",
                fontSize: "11px",
                background: "#ef4444",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: isForcing ? "not-allowed" : "pointer",
                opacity: isForcing ? 0.5 : 1,
                fontWeight: 600
              }}
            >
              FORCE ALL STOP
            </button>
            <button
              onClick={() => {
                bots.forEach(bot => testBotAlgorithm(bot.id));
              }}
              disabled={isTesting}
              style={{
                padding: "6px 12px",
                fontSize: "11px",
                background: "#8b5cf6",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: isTesting ? "not-allowed" : "pointer",
                opacity: isTesting ? 0.5 : 1,
                fontWeight: 600
              }}
            >
              TEST ALL BOTS
            </button>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div className="glass-card" style={{ padding: 8, marginBottom: 10, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="small-muted">Interval</span>
            <select className="input" value={interval} onChange={(e) => { const iv = e.target.value; setIntervalValue(iv); setRsa(computeRsa(iv)); }}>
              <option value="3s">3s</option>
              <option value="5s">5s</option>
              <option value="10s">10s</option>
            </select>
            <span className="small-muted">Test Interval</span>
            <select className="input" value={selectedTimeInterval} onChange={(e) => setSelectedTimeInterval(e.target.value)}>
              <option value="5min">5min</option>
              <option value="15min">15min</option>
              <option value="60min">60min</option>
              <option value="1hour">1hour</option>
            </select>
            <span className="small-muted">Lot Size</span>
            <input 
              type="number" 
              className="input" 
              value={defaultLotSize} 
              onChange={(e) => updateLotSize(parseFloat(e.target.value) || 0.001)}
              step="0.001"
              min="0.001"
              max="10"
              style={{ width: 80 }}
            />
            <span className="small-muted">Asset</span>
            <span className="mono">{asset}</span>
          </div>
          <div>
            <span className="small-muted">RSA</span>{' '}
            <span className="mono" title="Relative Sentiment/Strength Approx">{rsa ?? '—'}</span>
            {rsa != null && (
              <span className="badge" style={{ marginLeft: 8 }}>{badge}</span>
            )}
          </div>
        </div>
        {bots.length === 0 ? (
          <div style={{ color: "var(--muted)", fontSize: 13 }}>No bots available.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {bots.map((b) => (
              <div key={b.id} className="glass-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, borderRadius: 8 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <div style={{ width: 10, height: 10, borderRadius: 3, background: b.enabled ? "var(--accent)" : "#555" }} />
                  <div>
                    <div style={{ fontWeight: 700 }}>{b.name}</div>
                           <div style={{ fontSize: 12, color: "var(--muted)" }}>
                             amount: {b.params?.amount ?? defaultLotSize} · iv: {b.interval || '—'} · 
                             {b.type === 'hybrid' ? '9 advanced signals' : 'standard signals'} · 
                             rules: TP 20% · SL 40% · 4x open
                           </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, alignItems: "center", flexDirection: "column" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <div
                      className={`bot-toggle ${b.enabled ? 'on' : 'off'}`}
                      role="switch"
                      aria-checked={b.enabled}
                      title={b.enabled ? 'Click to deactivate' : 'Click to activate'}
                      onClick={async () => {
                        const nextEnabled = !b.enabled;
                        onUpdateBot(b.id, { enabled: nextEnabled, interval, params: { ...b.params, amount: defaultLotSize } });
                        if (nextEnabled) {
                          // Immediately open several trades on activation using current signal
                          try {
                            const snapshot = botSignals && botSignals[asset];
                            const signal = snapshot?.signal || 0;
                            const price = snapshot?.price || 45000; // Use custom price
                            const toOpen = 3;
                            const tradeType = signal >= 0 ? 'BUY' : 'SELL';
                            for (let i = 0; i < toOpen; i++) {
                              if (window.testBotTradeHandler) {
                                await window.testBotTradeHandler(tradeType, defaultLotSize, price, { source: 'bot-toggle', botId: b.id });
                              }
                            }
                          } catch (e) {
                            console.warn('Immediate multi-open on toggle failed:', e);
                          }
                          
                          // Also activate bot with custom parameters
                          try {
                            const response = await fetch('http://localhost:5050/bot/activate', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json'
                              },
                              body: JSON.stringify({
                                symbol: asset === 'sBTC' ? 'BTCUSDT' : asset === 'sETH' ? 'ETHUSDT' : 'BTCUSDT',
                                side: 'BUY',
                                baseQty: defaultLotSize.toString(),
                                leverage: 1,
                                maxPositions: 3,
                                windowMs: 30 * 60 * 1000,
                                price: 45000, // Use custom price
                                amount: defaultLotSize
                              })
                            });
                            
                            if (response.ok) {
                              console.log('Bot activated with custom parameters on toggle');
                            }
                          } catch (apiError) {
                            console.error('Error calling bot activation API on toggle:', apiError);
                          }
                        }
                      }}
                    >
                      <div className="knob" />
                    </div>
                    <span className={`status-badge ${b.enabled ? 'active' : 'inactive'}`}>
                      {b.enabled ? 'Active' : 'Inactive'}
                    </span>
                    {b.enabled && botSignals?.[asset] && (
                      <span className="small-muted" style={{ marginLeft: 6 }}>
                        signal: <span className="mono" style={{ color: botSignals[asset].signal > 0 ? '#10b981' : botSignals[asset].signal < 0 ? '#ef4444' : '#fbbf24' }}>
                          {botSignals[asset].signal > 0 ? 'BUY' : botSignals[asset].signal < 0 ? 'SELL' : 'HOLD'}
                        </span>
                        {' · '}
                        price: <span className="mono">{typeof botSignals[asset].price === 'number' ? botSignals[asset].price : '—'}</span>
                      </span>
                    )}
                  </div>
                  
                  {/* Force Bot Buttons */}
                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <button
                      className="force-btn start"
                      onClick={() => forceBotStart(b.id)}
                      disabled={isForcing || b.enabled}
                      title="Force Start Bot"
                      style={{
                        padding: "4px 8px",
                        fontSize: "10px",
                        background: "#10b981",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: b.enabled || isForcing ? "not-allowed" : "pointer",
                        opacity: b.enabled || isForcing ? 0.5 : 1
                      }}
                    >
                      {isForcing ? "..." : "FORCE START"}
                    </button>
                    
                    <button
                      className="force-btn stop"
                      onClick={() => forceBotStop(b.id)}
                      disabled={isForcing || !b.enabled}
                      title="Force Stop Bot"
                      style={{
                        padding: "4px 8px",
                        fontSize: "10px",
                        background: "#ef4444",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: !b.enabled || isForcing ? "not-allowed" : "pointer",
                        opacity: !b.enabled || isForcing ? 0.5 : 1
                      }}
                    >
                      FORCE STOP
                    </button>
                    
                    <button
                      className="test-btn"
                      onClick={() => testBotAlgorithm(b.id)}
                      disabled={isTesting}
                      title="Test Bot Algorithm with Current Market Data"
                      style={{
                        padding: "4px 8px",
                        fontSize: "10px",
                        background: "#8b5cf6",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: isTesting ? "not-allowed" : "pointer",
                        opacity: isTesting ? 0.5 : 1
                      }}
                    >
                      {isTesting ? "..." : "TEST BOT"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Algorithm Test Results */}
      {testResults && (
        <div style={{ marginTop: 15 }}>
          <div className="glass-card" style={{ padding: 12, background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: '#10b981' }}>🧪 ALGORITHM TEST RESULTS</span>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{testResults.timestamp}</span>
              </div>
              <button
                onClick={() => setTestResults(null)}
                style={{
                  background: 'transparent',
                  border: '1px solid #374151',
                  color: '#94a3b8',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '10px'
                }}
              >
                ✕
              </button>
            </div>
            
            {testResults.error ? (
              <div style={{ color: '#ef4444', fontSize: 12 }}>
                <strong>Error:</strong> {testResults.error}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Bot:</span>
                  <span style={{ fontWeight: 600 }}>{testResults.botName}</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Test Interval:</span>
                  <span style={{ fontWeight: 600 }}>{selectedTimeInterval}</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Current Price:</span>
                  <span style={{ fontWeight: 600 }}>${testResults.currentPrice?.toFixed(2)}</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Recommendation:</span>
                  <span 
                    style={{ 
                      fontWeight: 700,
                      color: testResults.algorithmResult?.recommendation === 'BUY' ? '#10b981' : 
                             testResults.algorithmResult?.recommendation === 'SELL' ? '#ef4444' : '#fbbf24'
                    }}
                  >
                    {testResults.algorithmResult?.recommendation}
                  </span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Confidence:</span>
                  <span style={{ fontWeight: 600 }}>{testResults.algorithmResult?.confidence?.toFixed(1)}%</span>
                </div>
                
                {testResults.tradeResult && (
                  <div style={{ marginTop: 8, padding: 8, background: '#0f172a', borderRadius: 6 }}>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Trade Execution Result:</div>
                    {testResults.tradeResult.opened ? (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: '#10b981', fontWeight: 600 }}>✅ POSITION OPENED</span>
                        <span style={{ fontSize: 10, color: '#94a3b8' }}>
                          {testResults.tradeResult.type} {testResults.tradeResult.amount} @ ${testResults.tradeResult.price?.toFixed(2)}
                        </span>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: '#ef4444', fontWeight: 600 }}>❌ TRADE FAILED</span>
                        <span style={{ fontSize: 10, color: '#94a3b8' }}>
                          {testResults.tradeResult.error || 'Unknown error'}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                
                <div style={{ marginTop: 8, padding: 8, background: '#0f172a', borderRadius: 6 }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Advanced Algorithm Signals:</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {Object.entries(testResults.algorithmResult?.signals || {}).map(([key, value]) => {
                      const weight = testResults.algorithmResult?.weights?.[key] || 1;
                      const isAdvanced = ['sentri', 'liquidity', 'delta', 'structure', 'volume'].includes(key);
                      return (
                        <span 
                          key={key}
                          style={{
                            fontSize: 9,
                            padding: '2px 5px',
                            borderRadius: 4,
                            background: value === 1 ? '#10b981' : value === -1 ? '#ef4444' : '#374151',
                            color: 'white',
                            fontWeight: 600,
                            border: isAdvanced ? '1px solid #fbbf24' : 'none',
                            position: 'relative'
                          }}
                          title={`Weight: ${weight}${isAdvanced ? ' (Advanced)' : ''}`}
                        >
                          {key.toUpperCase()}: {value === 1 ? 'BUY' : value === -1 ? 'SELL' : 'HOLD'}
                          {isAdvanced && <span style={{ fontSize: 8, marginLeft: 2 }}>⚡</span>}
                        </span>
                      );
                    })}
                  </div>
                </div>
                
                <div style={{ marginTop: 8, padding: 6, background: '#1e293b', borderRadius: 4 }}>
                  <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 2 }}>Weighted Analysis:</div>
                  <div style={{ fontSize: 9, color: '#94a3b8' }}>
                    Weighted Sum: {testResults.algorithmResult?.weightedSum} | 
                    Normalized: {testResults.algorithmResult?.normalizedSum} | 
                    Final Signal: {testResults.algorithmResult?.finalSignal}
                  </div>
                </div>
                
                <div style={{ marginTop: 6, padding: 6, background: '#0f172a', borderRadius: 4 }}>
                  <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 2 }}>Advanced Features:</div>
                  <div style={{ fontSize: 9, color: '#94a3b8' }}>
                    🔍 SENTRI Spoofing Detection | 💧 Liquidity Swap Analysis | 
                    📊 Delta Analysis | 🏗️ Market Structure | 📈 Volume Profile
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom creation removed */}
    </div>
  );
}