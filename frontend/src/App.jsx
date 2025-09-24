import React, { useState, useEffect, useRef, useMemo, Suspense, lazy, useCallback, memo, useTransition, useDeferredValue } from "react";
import { flushSync } from "react-dom";
import WalletConnect from "./components/walletConnect.jsx";
const CandlestickChart = lazy(() => import("./components/candlestickchart.jsx"));
const TradingViewChart = lazy(() => import("./components/tradingViewChart.jsx"));
const SimpleChart = lazy(() => import("./components/simpleChart.jsx"));
import TradePanel from "./components/tradePanel.jsx";
import BotsPanel from "./components/bots.jsx";
import PortfolioPanel from "./components/portfolio.jsx";
const PositionsPanel = lazy(() => import("./components/positions.jsx"));
const HistoryPanel = lazy(() => import("./components/history.jsx"));
import "./styles/app.css";
import * as strategies from "./utils/strategies.js";
import Login from "./components/login.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import LoadingSpinner from "./components/LoadingSpinner.jsx";
import LoadingSkeleton from "./components/LoadingSkeleton.jsx";
import { apiRequest, getAuthToken, setAuthToken } from "./services/api.js";
import { getServerTime, getBinanceAccount, placeBinanceOrder, cancelBinanceOrder } from "./services/api.js";
import errorHandler from "./services/errorHandler.js";
import performanceMonitor from "./utils/performanceMonitor.js";
const Admin = lazy(() => import("./components/admin.jsx"));

const App = memo(() => {
  const isProd = import.meta?.env?.MODE === 'production';
  const VERBOSE = false;
  const renderStartTime = useRef(performance.now());
  
  // --- app state ---
  const [account, setAccount] = useState(null);
  const [cashBalance, setCashBalance] = useState(null);
  const [positions, setPositions] = useState({});
  const [selectedAsset, setSelectedAsset] = useState("sBTC");
  const selectedAssetRef = useRef(selectedAsset);
  selectedAssetRef.current = selectedAsset;

  const [trades, setTrades] = useState([]);
  const [closingIds, setClosingIds] = useState(() => new Set());
  const [isClosingAll, setIsClosingAll] = useState(false);
  const [liveTrading, setLiveTrading] = useState(false);
  const [binanceBalance, setBinanceBalance] = useState(null);
  const [binanceLastSync, setBinanceLastSync] = useState(null);
  const [priceHistory, setPriceHistory] = useState({ sBTC: [], sETH: [], SEL: [], sGOLD: [], sEURUSD: [], sNIFTY: [] });
  const lastBotTradeAtRef = useRef({}); // per-asset cooldown tracking
  const allowedLiveEmail = 'professionthowheed@gmail.com';
  const [botSignals, setBotSignals] = useState({}); // live bot signal snapshot per asset

  const [bots, setBots] = useState([
    { id: "hybrid-1", name: "Hybrid Bot", type: "hybrid", interval: "3s", params: { amount: 0.01 }, rules: { takeProfitPct: 20, stopLossPct: 40, openBatch: 4 }, enabled: false },
  ]);
  const botsRef = useRef(bots);
  botsRef.current = bots;

  const [theme, setTheme] = useState("dark");
  const [chartType, setChartType] = useState("tradingview");
  const evalIntervalRef = useRef(null);
  const workerRef = useRef(null);
  const workerReqIdRef = useRef(0);
  const signalQueueRef = useRef({});
  const signalRafRef = useRef(0);
  const [user, setUser] = useState(null);
  const hasLoadedDataRef = useRef(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [isPending, startTransition] = useTransition();
  const deferredPositions = useDeferredValue(positions);
  const deferredTrades = useDeferredValue(trades);
  const [verbose, setVerbose] = useState(false);
  const [pollingMode, setPollingMode] = useState('auto'); // auto | low | normal | high
  const requestIdle = useRef(typeof window !== 'undefined' && window.requestIdleCallback ? window.requestIdleCallback : (cb) => setTimeout(() => cb({ timeRemaining: () => 50, didTimeout: false }), 1));

  // left nav panel open/closed
  const [leftOpen, setLeftOpen] = useState(true);
  
  // bottom positions panel open/closed
  const [bottomOpen, setBottomOpen] = useState(false);

  // left panel navigation state
  const [leftPanelTab, setLeftPanelTab] = useState("portfolio");

  // Constants
  const BASE_LEFT = 18;
  const PANEL_OPEN_WIDTH = 360;
  const PANEL_CLOSED_WIDTH = 72;
  const HANDLE_OVERLAP = 12;
  const BOTTOM_OPEN_HEIGHT = 320;
  const BOTTOM_CLOSED_HEIGHT = 56;

  // Locale number formatting for UI values
  const formatNumber = useMemo(() => new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 }), []);

  // current market prices
  const [currentPrices, setCurrentPrices] = useState({
    sBTC: null,
    sETH: null,
    SEL: 0.02,
    sGOLD: 1960,
    sEURUSD: 1.10,
    sNIFTY: 19500,
  });

  const assetToSymbol = useCallback((asset) => {
    if (asset === 'sBTC') return 'BTCUSDT';
    if (asset === 'sETH') return 'ETHUSDT';
    if (asset === 'SEL') return 'SELUSDT';
    return null;
  }, []);

  // Performance monitoring
  useEffect(() => {
    const renderTime = performance.now() - renderStartTime.current;
    performanceMonitor.recordRenderTime('App', renderTime);
    renderStartTime.current = performance.now();
  });

  // toggle functions
  const toggleLeft = () => {
    setLeftOpen((v) => !v);
    setTimeout(() => {
      try {
        window.dispatchEvent(new Event("resize"));
      } catch (e) {}
    }, 420);
  };

  const toggleBottom = () => {
    setBottomOpen((v) => !v);
    setTimeout(() => {
      try {
        window.dispatchEvent(new Event("resize"));
      } catch (e) {}
    }, 420);
  };

  // Load trades from database
  const loadTradesFromDatabase = useCallback(async () => {
    try {
      const token = getAuthToken();
      if (!token) {
        console.log('No auth token for loading trades');
        return;
      }
      
      console.log('Loading trades from database...');
      const startTime = performance.now();
      const trades = await apiRequest('/trades?hours=168&limit=1000');
      const endTime = performance.now();
      
      performanceMonitor.recordMetric('apiCalls', {
        url: '/trades?hours=168',
        duration: endTime - startTime,
        status: 200,
        success: true,
        timestamp: Date.now()
      });
      
      console.log('Trades loaded:', trades);
      
      if (Array.isArray(trades)) {
        const mapFn = (t) => ({
          id: t.id,
          type: t.side,
          amount: t.qty,
          price: t.entry_price,
          asset: t.asset,
          time: new Date(t.opened_at).toLocaleString(),
          ts: new Date(t.opened_at).getTime(),
          leverage: 100,
          dbId: t.id,
          closed: !!t.closed_at,
          exitPrice: t.exit_price,
          profitLoss: t.profit_loss
        });
        // Defer heavy mapping to idle time
        requestIdle.current(() => {
          const mapped = trades.map(mapFn);
          startTransition(() => setTrades(mapped));
        });
        if (window.__VERBOSE__) console.log('Trades processed and set:', trades.length);
      } else {
        console.warn('Invalid trades data received:', trades);
      }
    } catch (e) {
      errorHandler.handleApiError(e, {
        url: '/trades?hours=168',
        method: 'GET'
      });
      console.warn("Failed to load trades from database:", e);
    }
  }, []);

  // Load positions from database with caching
  const loadPositionsFromDatabase = useCallback(async () => {
    try {
      const token = getAuthToken();
      if (!token) {
        console.log('No auth token for loading positions');
        return;
      }
      
      // Check cache first (short TTL to avoid stale open positions)
      const cacheKey = 'positions_cache_v2_hours0_limit1000';
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        // Use cache if less than 5 seconds old (fresher for open positions)
        if (Date.now() - timestamp < 5000) {
          console.log('Using cached positions');
          setPositions(data);
          return;
        }
      }
      
      console.log('Loading positions from database...');
      // Fetch all open-able trades (no hours limit, higher cap)
      const trades = await apiRequest('/trades?hours=0&limit=1000');
      console.log('Trades for positions:', trades);
      
      if (Array.isArray(trades)) {
        const openTrades = trades.filter(trade => !trade.closed_at);
        console.log('Open trades found:', openTrades.length);
        
        const positionsByAsset = {};
        
        openTrades.forEach(trade => {
          if (!positionsByAsset[trade.asset]) {
            positionsByAsset[trade.asset] = [];
          }
          
          positionsByAsset[trade.asset].push({
            id: trade.id,
            side: trade.side === 'BUY' ? 'LONG' : 'SHORT',
            amount: trade.qty,
            entryPrice: trade.entry_price,
            leverage: 100,
            asset: trade.asset,
            openedAt: new Date(trade.opened_at).toLocaleString(),
            openedAtTs: new Date(trade.opened_at).getTime(),
            dbId: trade.id
          });
        });
        
        console.log('Positions processed:', positionsByAsset);
        setPositions(positionsByAsset);
        
        // Cache the result
        localStorage.setItem(cacheKey, JSON.stringify({
          data: positionsByAsset,
          timestamp: Date.now()
        }));
      } else {
        console.warn('Invalid trades data for positions:', trades);
      }
    } catch (e) {
      console.warn("Failed to load positions from database:", e);
    }
  }, []);

  // Load bot status
  const loadBotStatus = useCallback(async () => {
    try {
      const token = getAuthToken();
      if (!token) return;

      const status = await apiRequest('/bot/status');
      console.log('Bot status:', status);
      
      // Update bot status in state if needed
      if (status.bot_enabled !== undefined) {
        // You can add bot status to state if needed
        console.log(`Bot enabled: ${status.bot_enabled}, Open positions: ${status.open_positions}/${status.max_positions}`);
      }
    } catch (e) {
      console.warn("Failed to load bot status:", e);
    }
  }, []);

  // Initialize app (local state only; avoid triggering network loads here)
  useEffect(() => {
    try {
      const savedBots = localStorage.getItem("selina_bots");
      if (savedBots) setBots(JSON.parse(savedBots));

      const savedBalance = localStorage.getItem("selina_balance");
      if (savedBalance !== null) setCashBalance(Number(savedBalance));
      else setCashBalance((b) => (b == null ? 1000 : b));

      const token = getAuthToken();
      if (!token) {
        const savedTrades = localStorage.getItem("selina_trades");
        if (savedTrades) setTrades(JSON.parse(savedTrades));

        const savedPositions = localStorage.getItem("selina_positions");
        if (savedPositions) setPositions(JSON.parse(savedPositions));
      }
    } catch (e) {
      console.warn("Failed to load saved state:", e);
    }
  }, [loadTradesFromDatabase, loadPositionsFromDatabase, loadBotStatus]);

  // Load user data and then fetch server state once
  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      console.log('No auth token found');
      setIsLoadingUser(false);
      return;
    }
    
    console.log('Token found, fetching user data...');
    apiRequest('/me', { timeoutMs: 25000 })
      .then((user) => {
        console.log('User data received:', user);
        setUser(user);
        if (!hasLoadedDataRef.current) {
          hasLoadedDataRef.current = true;
          loadTradesFromDatabase();
          loadPositionsFromDatabase();
          loadBotStatus();
        }
      })
      .catch((error) => {
        console.error('Failed to fetch user data:', error);
        if (error && Number(error.status) === 401) {
        setAuthToken('');
        setUser(null);
        } else {
          // Keep token for transient/network/server errors
          console.warn('Keeping token; non-auth error when fetching /me');
        }
      })
      .finally(() => {
        setIsLoadingUser(false);
      });
  }, [loadTradesFromDatabase, loadPositionsFromDatabase]);

  // Live trading: poll Binance account when enabled
  useEffect(() => {
    if (!user || user.email !== allowedLiveEmail) return;
    let timer;
    const poll = async () => {
      if (!liveTrading) return;
      try {
        const acct = await getBinanceAccount();
        // Prefer USDT balance for header
        const usdt = (acct?.balances || []).find((b) => b.asset === 'USDT');
        const total = usdt ? Number(usdt.free) + Number(usdt.locked) : undefined;
        setBinanceBalance(total != null ? Number(total.toFixed ? total.toFixed(2) : total) : null);
        setBinanceLastSync(new Date());
      } catch (e) {
        console.warn('Failed to fetch Binance account:', e?.message || e);
      }
      timer = setTimeout(poll, 10000);
    };
    poll();
    return () => timer && clearTimeout(timer);
  }, [liveTrading]);

  // Ensure liveTrading is disabled for non-allowed users
  useEffect(() => {
    if (!user || user.email !== allowedLiveEmail) {
      if (liveTrading) setLiveTrading(false);
    }
  }, [user]);

  // Price fetching with caching
  const fetchPrices = useCallback(async () => {
    try {
      // Check cache first
      const cacheKey = 'prices_cache';
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        // Use cache if less than 5 seconds old
        if (Date.now() - timestamp < 5000) {
          setCurrentPrices(prev => ({ ...prev, ...data }));
          return;
        }
      }

      const symbols = ["BTCUSDT", "ETHUSDT"];
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // Reduced timeout
      
      const resArr = await Promise.all(
        symbols.map((s) =>
          fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${s}`, {
            signal: controller.signal,
            headers: {
              'Accept': 'application/json',
            }
          }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
        )
      );
      
      clearTimeout(timeoutId);
      
      const next = { ...currentPrices };
      resArr.forEach((r) => {
        if (r && r.symbol && r.price) {
          if (r.symbol === "BTCUSDT") next.sBTC = Number(parseFloat(r.price).toFixed(6));
          if (r.symbol === "ETHUSDT") next.sETH = Number(parseFloat(r.price).toFixed(6));
        }
      });

      next.sGOLD = next.sGOLD ?? 1960;
      next.sEURUSD = next.sEURUSD ?? 1.10;
      next.sNIFTY = next.sNIFTY ?? 19500;
      next.SEL = next.SEL ?? 0.02;

      // Batch visual update for smoother paint
      requestAnimationFrame(() => setCurrentPrices(next));

      // Cache the result
      localStorage.setItem(cacheKey, JSON.stringify({
        data: next,
        timestamp: Date.now()
      }));
    } catch (e) {
      console.warn('Price fetch error:', e.message);
      setCurrentPrices((p) => ({
        ...p,
        SEL: p.SEL ?? 0.02,
        sBTC: p.sBTC ?? 20000,
        sETH: p.sETH ?? 1500,
        sGOLD: p.sGOLD ?? 1960,
        sEURUSD: p.sEURUSD ?? 1.10,
        sNIFTY: p.sNIFTY ?? 19500,
      }));
    }
  }, [currentPrices]);

  // Price polling
  useEffect(() => {
    fetchPrices();
    const hasEnabledBots = botsRef.current?.some?.(b => b.enabled);
    const calcInterval = () => {
      if (pollingMode === 'low') return 12000;
      if (pollingMode === 'high') return hasEnabledBots ? 800 : 1500;
      // auto
      if (document.hidden && !hasEnabledBots) return 16000;
      if (document.hidden && hasEnabledBots) return 6000;
      return hasEnabledBots ? 1000 : 3000;
    };
    let id = setInterval(fetchPrices, calcInterval());
    const onVis = () => {
      clearInterval(id);
      id = setInterval(fetchPrices, calcInterval());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => clearInterval(id);
  }, [pollingMode]);

  // Verbosity toggle: gate console.log for smoother performance
  useEffect(() => {
    try {
      if (!window.__orig_console_log) window.__orig_console_log = console.log;
      if (!window.__orig_console_warn) window.__orig_console_warn = console.warn;
      if (!window.__orig_console_info) window.__orig_console_info = console.info;
      if (verbose) {
        console.log = window.__orig_console_log;
        console.warn = window.__orig_console_warn;
        console.info = window.__orig_console_info;
      } else {
        console.log = function(){};
        console.warn = window.__orig_console_warn; // keep warnings
        console.info = function(){};
      }
      window.__VERBOSE__ = verbose;
    } catch (e) {}
    return () => {
      try {
        if (window.__orig_console_log) console.log = window.__orig_console_log;
        if (window.__orig_console_warn) console.warn = window.__orig_console_warn;
        if (window.__orig_console_info) console.info = window.__orig_console_info;
      } catch (e) {}
    };
  }, [verbose]);

  // Extend price fetch to accumulate simple price history for bots and offload calc to worker
  useEffect(() => {
    // init worker once
    if (!workerRef.current) {
      try {
        workerRef.current = new Worker(new URL('./workers/botWorker.js', import.meta.url), { type: 'module' });
        workerRef.current.onmessage = (ev) => {
          const data = ev.data || {};
          if (data.type === 'signal' && data.asset) {
            // batch signals and flush once per frame
            signalQueueRef.current[data.asset] = {
              signal: data.signal,
              confidence: data.confidence,
              price: data.price,
              updatedAt: data.updatedAt,
            };
            if (!signalRafRef.current) {
              signalRafRef.current = requestAnimationFrame(() => {
                signalRafRef.current = 0;
                const queued = signalQueueRef.current;
                signalQueueRef.current = {};
                setBotSignals((prev) => ({ ...prev, ...queued }));
              });
            }
          }
        };
      } catch (e) {}
    }

    const assets = Object.keys(currentPrices);
    // Batch history update for smoother UI
    requestAnimationFrame(() => {
    setPriceHistory((prev) => {
      const next = { ...prev };
      assets.forEach((a) => {
        const p = currentPrices[a];
        if (typeof p === 'number' && Number.isFinite(p)) {
            const arr = (next[a] || []).slice(-999);
          if (arr.length === 0 || arr[arr.length - 1] !== p) {
            arr.push(p);
          }
          next[a] = arr;
        }
      });
      return next;
    });
    });

    // post work to worker for enabled bots (sBTC focus)
    try {
      const enabledBots = (botsRef.current || []).filter((b) => b.enabled);
      if (enabledBots.length && workerRef.current) {
        const a = 'sBTC';
        const hist = (priceHistory[a] || []).slice(-300);
        const price = currentPrices[a];
        if (hist.length >= 30 && typeof price === 'number') {
          workerRef.current.postMessage({ type: 'calc', asset: a, history: hist, price });
        }
      }
    } catch (e) {}
  }, [currentPrices]);

  // Bot engine: automatically trade when enabled (BTC-only, faster eval)
  useEffect(() => {
    const baseInterval = 1000; // target 1s
    let timer;
    const maxPositionsPerAsset = 4;

    const ema = (values, period) => {
      if (!values || values.length < period) return null;
      const k = 2 / (period + 1);
      let e = values[values.length - period];
      for (let i = values.length - period + 1; i < values.length; i++) {
        e = values[i] * k + e * (1 - k);
      }
      return e;
    };

    const loop = async () => {
      const tickStart = performance.now();
      try {
        const enabledBots = (botsRef.current || []).filter((b) => b.enabled);
        if (enabledBots.length === 0) {
          // Clear signals if no bots are enabled
          if (Object.keys(botSignals).length) setBotSignals({});
          timer = setTimeout(loop, baseInterval);
          return;
        }

        for (const bot of enabledBots) {
          const assets = ['sBTC']; // restrict to BTC only
          for (const asset of assets) {
            const history = priceHistory[asset] || [];
            if (history.length < 30) continue;

            const emaFast = ema(history, 12);
            const emaSlow = ema(history, 26);
            if (emaFast == null || emaSlow == null) continue;

            const momentum = emaFast - emaSlow; // >0 bullish, <0 bearish
            const threshold = 0; // neutral threshold; can tune via bot.params.threshold

            // RSI filter (14)
            const rsi = (values, period = 14) => {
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
            };
            const rsi14 = rsi(history, 14);

            // Compute simple live signal snapshot for UI with throttling
            let liveSignal = 0;
            if (momentum > 0 && (rsi14 == null || rsi14 < 70)) liveSignal = 1;
            else if (momentum < 0 && (rsi14 == null || rsi14 > 30)) liveSignal = -1;
            const confidence = Math.min(100, Math.round(Math.abs(momentum) * 1000));
            const priceNow = currentPrices[asset];
            setBotSignals((prev) => {
              const prevSnap = prev?.[asset];
              const nowTs = Date.now();
              // throttle updates to ~1/sec per asset
              if (prevSnap && nowTs - (prevSnap.updatedAt || 0) < 900) return prev;
              return { ...prev, [asset]: { signal: liveSignal, confidence, price: priceNow, updatedAt: nowTs } };
            });

            const now = Date.now();
            const lastAt = lastBotTradeAtRef.current[asset] || 0;
            const cooldownMs = (bot.params?.cooldownMs != null ? bot.params.cooldownMs : 10000); // configurable cooldown, default 10s
            if (now - lastAt < cooldownMs) continue;

            const openArr = (positions[asset] || []);
            const maxOpen = bot.rules?.openBatch ?? maxPositionsPerAsset;
            if (openArr.length >= maxOpen) continue;

            const amount = bot.params?.amount || 0.01;
            const rsiUpper = bot.params?.rsiUpper ?? 70;
            const rsiLower = bot.params?.rsiLower ?? 30;
            const lastSignal = botSignals?.[asset]?.signal || 0;
            if (momentum > threshold && (rsi14 == null || rsi14 < rsiUpper)) {
              // Only open if current signal changed to BUY
              if (lastSignal <= 0) {
              await handleTrade('BUY', amount, currentPrices[asset], { source: 'bot', botId: bot.id });
              lastBotTradeAtRef.current[asset] = now;
              }
            } else if (momentum < -threshold && (rsi14 == null || rsi14 > rsiLower)) {
              // Only open if current signal changed to SELL
              if (lastSignal >= 0) {
              await handleTrade('SELL', amount, currentPrices[asset], { source: 'bot', botId: bot.id });
              lastBotTradeAtRef.current[asset] = now;
              }
            }

            // TP/SL auto-close
            const takeProfitPct = (bot.rules?.takeProfitPct ?? 20) / 100;
            const stopLossPct = (bot.rules?.stopLossPct ?? 40) / 100;
            const price = currentPrices[asset];
            if (typeof price === 'number' && openArr.length > 0) {
              // Adaptive batch size based on available time budget
              const elapsed = performance.now() - tickStart;
              const budgetMs = 8; // keep under ~8ms per tick for smoothness
              let batchSize = 4;
              if (elapsed > budgetMs) batchSize = 1;
              const batch = openArr.slice(0, Math.max(1, batchSize));
              for (const pos of batch) {
                const notional = pos.amount * pos.entryPrice;
                let pnl = pos.side === 'LONG' ? (price - pos.entryPrice) * pos.amount : (pos.entryPrice - price) * pos.amount;
                if (pnl >= takeProfitPct * notional || -pnl >= stopLossPct * notional) {
                  await closePosition(asset, pos.id, price);
                }
              }
            }
          }
        }
      } finally {
        // If we overran budget significantly, back off a bit
        const elapsed = performance.now() - tickStart;
        const nextDelay = elapsed > 16 ? Math.min(2000, baseInterval + (elapsed - 16)) : baseInterval;
        timer = setTimeout(loop, nextDelay);
      }
    };

    timer = setTimeout(loop, baseInterval);
    return () => timer && clearTimeout(timer);
  }, [positions, priceHistory, currentPrices]);

  // Compute equity
  const computeEquity = () => {
    let cash = typeof cashBalance === "number" ? cashBalance : 0;
    let total = cash;
    for (const assetKey of Object.keys(positions)) {
      const posArr = positions[assetKey] || [];
      const price = currentPrices[assetKey] ?? (assetKey === "sBTC" ? 20000 : assetKey === "sETH" ? 1500 : 0.02);
      posArr.forEach((pos) => {
        const notional = pos.amount * pos.entryPrice;
        const margin = notional / pos.leverage;
        let unrealized = 0;
        if (pos.side === "LONG") unrealized = (price - pos.entryPrice) * pos.amount;
        else unrealized = (pos.entryPrice - price) * pos.amount;
        total += margin + unrealized;
      });
    }
    return Number(total.toFixed(8));
  };

  const equity = useMemo(() => computeEquity(), [positions, currentPrices, cashBalance]);

  // Handle trade
  const handleTrade = useCallback(async (type, amount, price, extra = {}) => {
    const amt = typeof amount === "string" ? parseFloat(amount) : amount;
    const marketPrice = price ?? currentPrices[selectedAsset] ?? (selectedAsset === "sBTC" ? 20000 : selectedAsset === "sETH" ? 1500 : 0.02);
    const p = typeof marketPrice === "string" ? parseFloat(marketPrice) : marketPrice;
    if (!amt || amt <= 0) {
      console.warn("Invalid trade amount", amount);
      return;
    }

    const leverage = 100;
    const notional = amt * p;
    const margin = notional / leverage;

    // Live trading pathway (Binance MARKET order)
    if (liveTrading) {
      const symbol = assetToSymbol(selectedAsset);
      if (!symbol) {
        alert('Live trading not supported for asset: ' + selectedAsset);
        return;
      }
      try {
        await placeBinanceOrder({ symbol, side: type, type: 'MARKET', quantity: String(amt) });
        // Add marker only
        const newTrade = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          type,
          amount: Number(amt.toFixed ? amt.toFixed(8) : amt),
          price: Number(p?.toFixed ? p.toFixed(8) : p) || null,
          asset: selectedAsset,
          time: new Date().toLocaleString(),
          ts: Date.now(),
          leverage,
          live: true,
          ...extra,
        };
        setTrades((prev) => [newTrade, ...(prev || [])]);
        return;
      } catch (e) {
        console.error('Live order failed:', e);
        alert('Failed to place live order: ' + (e?.message || 'Unknown error'));
        return;
      }
    }

    if (typeof cashBalance !== "number" || cashBalance < margin - 1e-12) {
      console.warn("Insufficient cash for margin", cashBalance, margin);
      alert("Insufficient demo cash to open position with 100x leverage");
      return;
    }

    const token = getAuthToken();
    let dbId = null;

    if (token) {
      try {
        const resp = await apiRequest('/trades/open', { 
          method: 'POST', 
          body: { 
            asset: selectedAsset, 
            side: type, 
            qty: amt, 
            entry_price: p, 
            opened_at: new Date().toISOString() 
          },
          timeoutMs: 15000,
        });
        dbId = resp?.id;
      } catch (e1) {
        if (String(e1?.name || '').includes('AbortError')) {
          try {
            const resp2 = await apiRequest('/trades/open', { 
              method: 'POST', 
              body: { 
                asset: selectedAsset, 
                side: type, 
                qty: amt, 
                entry_price: p, 
                opened_at: new Date().toISOString() 
              },
              timeoutMs: 22000,
            });
            dbId = resp2?.id;
          } catch (e2) {
            console.error("Failed to create trade in database:", e2);
            alert("Failed to open trade. Please try again.");
            return;
          }
        } else {
          console.error("Failed to create trade in database:", e1);
          alert("Failed to open trade. Please try again.");
          return;
        }
      }
    }

    // INSTANT UI UPDATE (optimistic) with synchronous flush for snappy UI
    const tempId = Date.now();
    const optimisticPos = {
      id: tempId,
      side: type === "BUY" ? "LONG" : "SHORT",
      amount: amt,
      entryPrice: Number(p.toFixed ? p.toFixed(8) : p),
      leverage,
      asset: selectedAsset,
      openedAt: new Date().toLocaleString(),
      openedAtTs: Date.now(),
      dbId: null,
      ...extra,
    };

    const optimisticTrade = {
      id: tempId + Math.floor(Math.random() * 1000),
      type,
      amount: Number(amt.toFixed ? amt.toFixed(8) : amt),
      price: Number(p?.toFixed ? p.toFixed(8) : p) || null,
      asset: selectedAsset,
      time: new Date().toLocaleString(),
      ts: Date.now(),
      leverage,
      dbId: null,
      ...extra,
    };

    try {
      flushSync(() => {
        setCashBalance((prev) => Number(((prev || 0) - margin).toFixed(8)));
        setPositions((prev) => {
          const next = { ...(prev || {}) };
          next[selectedAsset] = (next[selectedAsset] || []).concat([optimisticPos]);
          return next;
        });
        setTrades((prev) => [optimisticTrade, ...(prev || [])]);
      });
    } catch (_) {
      // fallback without flush if not supported
    setCashBalance((prev) => Number(((prev || 0) - margin).toFixed(8)));
    startTransition(() => {
      setPositions((prev) => {
        const next = { ...(prev || {}) };
          next[selectedAsset] = (next[selectedAsset] || []).concat([optimisticPos]);
        return next;
      });
        setTrades((prev) => [optimisticTrade, ...(prev || [])]);
    });
    }

    // FIRE-AND-FORGET ORDER SERVICE (instant execution)
    try {
      const osUrl = type === 'BUY' ? 'http://localhost:5050/orders/market/buy' : 'http://localhost:5050/orders/market/sell';
      const controller = new AbortController();
      const to = setTimeout(() => controller.abort(), 500); // Reduced timeout for faster response
      fetch(osUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ symbol: assetToSymbol(selectedAsset) || 'BTCUSDT', qty: amt }),
        signal: controller.signal,
      }).catch(() => {}).finally(() => clearTimeout(to));
    } catch {}

    // BACKGROUND PERSIST TO DB (non-blocking, with retry)
    const tokenBg = getAuthToken();
    if (tokenBg) {
      (async () => {
        let retries = 3;
        while (retries > 0) {
          try {
            const resp = await apiRequest('/trades/open', {
              method: 'POST',
              body: {
                asset: selectedAsset,
                side: type,
                qty: amt,
                entry_price: p,
                opened_at: new Date().toISOString()
              },
              timeoutMs: 5000, // Reduced timeout
            });
            const newId = resp?.id;
            if (newId) {
              startTransition(() => {
                setPositions((prev) => {
                  const next = { ...(prev || {}) };
                  const arr = (next[selectedAsset] || []).map((pp) => pp.id === optimisticPos.id ? { ...pp, dbId: newId } : pp);
                  next[selectedAsset] = arr;
                  return next;
                });
                setTrades((prev) => (prev || []).map((t) => t.id === optimisticTrade.id ? { ...t, dbId: newId } : t));
              });
              break; // Success, exit retry loop
            }
          } catch (e) {
            retries--;
            if (retries === 0) {
              console.warn('Failed to persist trade to database after retries');
            } else {
              await new Promise(resolve => setTimeout(resolve, 1000)); // Wait before retry
            }
          }
        }
      })();
    }
  }, [selectedAsset, currentPrices, cashBalance, positions]);

  // Close position
  const closePosition = useCallback(async (asset, positionId, closePrice) => {
    const price = closePrice ?? (currentPrices[asset] ?? (asset === "sBTC" ? 20000 : asset === "sETH" ? 1500 : 0.02));
    
    const positionToClose = positions[asset]?.find(p => p.id === positionId);
    if (!positionToClose) return;

    const notional = positionToClose.amount * positionToClose.entryPrice;
    const margin = notional / positionToClose.leverage;
    let pnl = 0;
    if (positionToClose.side === "LONG") pnl = (price - positionToClose.entryPrice) * positionToClose.amount;
    else pnl = (positionToClose.entryPrice - price) * positionToClose.amount;

    if (liveTrading) {
      const symbol = assetToSymbol(asset);
      if (!symbol) {
        alert('Live closing not supported for asset: ' + asset);
        return;
      }
      try {
        const side = positionToClose.side === 'LONG' ? 'SELL' : 'BUY';
        await placeBinanceOrder({ symbol, side, type: 'MARKET', quantity: String(positionToClose.amount) });
      } catch (e) {
        console.error('Live close failed:', e);
        alert('Failed to close live position: ' + (e?.message || 'Unknown error'));
        return;
      }
    }

    // Mark as closing (disable button)
    setClosingIds((prev) => new Set(prev).add(positionId));

    // Optimistically update UI
    const previousPositions = positions;
    startTransition(() => {
    setPositions((prev) => {
      const next = { ...prev };
      const arr = (next[asset] || []).slice();
      const idx = arr.findIndex((p) => p.id === positionId);
      if (idx === -1) return prev;
      arr.splice(idx, 1);
      next[asset] = arr;
      return next;
      });
    });

    if (!liveTrading) setCashBalance((prevCash) => Number(((prevCash || 0) + margin + pnl).toFixed(8)));
    
    startTransition(() => {
    setTrades((prev) => [
      { 
        id: Date.now() + Math.floor(Math.random() * 1000), 
        type: "CLOSE", 
        asset, 
        price: closePrice, 
        time: new Date().toLocaleString(),
        ts: Date.now()
      },
      ...(prev || []),
    ]);
    });

    // Fire-and-handle API in background with rollback on failure
    const token = getAuthToken();
    if (token && positionToClose.dbId) {
      try {
        await apiRequest('/trades/close', { 
          method: 'POST', 
          body: { 
            trade_id: positionToClose.dbId, 
            exit_price: price 
          },
          timeoutMs: 5000,
        });
      } catch (e) {
        console.error("Failed to close trade in database:", e);
        // Rollback optimistic changes
        setPositions(previousPositions);
        if (!liveTrading) setCashBalance((prevCash) => Number(((prevCash || 0) - margin - pnl).toFixed(8)));
        alert("Failed to close position. Please try again.");
      } finally {
        setClosingIds((prev) => {
          const next = new Set(prev);
          next.delete(positionId);
          return next;
        });
      }
    } else {
      // No API needed; clear closing state
      setClosingIds((prev) => {
        const next = new Set(prev);
        next.delete(positionId);
        return next;
      });
    }
  }, [currentPrices, positions]);

  // Close all positions with improved error handling
  const closeAllPositions = useCallback(async () => {
    const allPositions = [];
    Object.keys(positions).forEach(asset => {
      (positions[asset] || []).forEach(pos => {
        allPositions.push({ ...pos, asset });
      });
    });

    if (allPositions.length === 0) {
      console.log('No positions to close');
      return;
    }

    console.log(`Closing ${allPositions.length} positions...`);
    setIsClosingAll(true);
    
    let totalPnl = 0;
    let totalMargin = 0;
    let successCount = 0;
    let errorCount = 0;

    // Prefer backend batch close if authenticated
    const token = getAuthToken();
    if (token) {
      try {
        await apiRequest('/trades/close-all', { method: 'POST' });
      } catch (e) {
        console.warn('Batch close failed, falling back to client-side:', e?.message || e);
      }
    }

    // Close positions in waves to reduce main-thread pressure and server load
    const chunkSize = 20;
    const chunks = [];
    for (let i = 0; i < allPositions.length; i += chunkSize) chunks.push(allPositions.slice(i, i + chunkSize));

    const results = [];
    for (const chunk of chunks) {
      const wave = await Promise.all(chunk.map(async (pos) => {
        try {
          const price = currentPrices[pos.asset] ?? (pos.asset === "sBTC" ? 20000 : pos.asset === "sETH" ? 1500 : 0.02);
          const notional = pos.amount * pos.entryPrice;
          const margin = notional / pos.leverage;
          let pnl = 0;
          if (pos.side === "LONG") pnl = (price - pos.entryPrice) * pos.amount;
          else pnl = (pos.entryPrice - price) * pos.amount;

          if (liveTrading) {
            const symbol = assetToSymbol(pos.asset);
            if (symbol) {
              const side = pos.side === 'LONG' ? 'SELL' : 'BUY';
              try {
                await placeBinanceOrder({ symbol, side, type: 'MARKET', quantity: String(pos.amount) });
                successCount++;
              } catch (e) {
                console.error('Live close failed:', e);
                errorCount++;
              }
            } else {
              errorCount++;
            }
          } else {
            // Close in database if it has dbId
            const token2 = getAuthToken();
            if (token2 && pos.dbId) {
              try {
                await apiRequest('/trades/close', { 
                  method: 'POST', 
                  body: { 
                    trade_id: pos.dbId, 
                    exit_price: price 
                  },
                  timeoutMs: 5000,
                });
                successCount++;
              } catch (e) {
                console.error("Failed to close trade in database:", e);
                errorCount++;
              }
            } else {
              successCount++;
            }
          }

          return { pnl, margin, success: true };
        } catch (e) {
          console.error("Error closing position:", e);
          errorCount++;
          return { pnl: 0, margin: 0, success: false };
        }
      }));
      results.push(...wave);
      // Small delay to yield UI and avoid long handlers
      await new Promise((r) => setTimeout(r, 50));
    }
    
    // Calculate totals
    results.forEach(result => {
      if (result.success) {
        totalPnl += result.pnl;
        totalMargin += result.margin;
      }
    });

    // Clear all positions
    startTransition(() => {
    setPositions({});
    });
    
    // Update cash balance (demo only)
    if (!liveTrading) setCashBalance((prevCash) => Number(((prevCash || 0) + totalMargin + totalPnl).toFixed(8)));
    
    // Add close all trade record
    startTransition(() => {
    setTrades((prev) => [
      { 
        id: Date.now() + Math.floor(Math.random() * 1000), 
        type: "CLOSE ALL", 
        asset: "ALL", 
        price: 0, 
        time: new Date().toLocaleString(),
        ts: Date.now(),
        pnl: totalPnl,
        margin: totalMargin
      },
      ...(prev || []),
    ]);
    });

    // Clear cache
    localStorage.removeItem('positions_cache');

    console.log(`Closed ${successCount} positions successfully. ${errorCount} errors. Total PnL: ${totalPnl.toFixed(8)}, Total Margin: ${totalMargin.toFixed(8)}`);
    
    if (errorCount > 0) {
      alert(`Closed ${successCount} positions successfully. ${errorCount} positions had errors. Please check the console for details.`);
    }
    setIsClosingAll(false);
  }, [currentPrices, positions]);

  // Bot management
  const addBot = (bot) => setBots((prev) => [{ ...bot, id: String(Date.now()) }, ...prev]);
  const updateBot = (id, patch) => {
    console.log('Updating bot:', id, patch);
    setBots((prev) => {
      const updated = prev.map((b) => (b.id === id ? { ...b, ...patch } : b));
      console.log('Bot state after update:', updated);
      return updated;
    });
  };
  const removeBot = (id) => setBots((prev) => prev.filter((b) => b.id !== id));

  // Set up test bot trade handler for bot testing
  useEffect(() => {
    window.testBotTradeHandler = handleTrade;
    return () => {
      delete window.testBotTradeHandler;
    };
  }, [handleTrade]);

  // Clear history
  const clearHistory = () => {
    setTrades([]);
    try {
      localStorage.removeItem("selina_trades");
    } catch (e) {}
  };

  // Handle left position
  const handleLeft = leftOpen ? BASE_LEFT + PANEL_OPEN_WIDTH - HANDLE_OVERLAP : BASE_LEFT;

  if (isLoadingUser) {
    return (
      <div className={`app ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
        <LoadingSpinner size="large" text="Loading application..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className={`app ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
        <Login fullScreen onSuccess={async (data) => {
          console.log('Login success callback triggered with:', data);
          setIsLoadingUser(true);
          try { 
            const me = await apiRequest('/me', { timeoutMs: 25000 }); 
            console.log('User data after login:', me);
            setUser(me); 
          } catch (error) {
            console.error('Failed to fetch user after login:', error);
          } finally {
            setIsLoadingUser(false);
          }
        }} />
      </div>
    );
  }

  const isSudo = user?.email === 'factscrying@gmail.com';

  return (
    <ErrorBoundary>
      <div className={`app ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
        {/* Left fixed mirror panel */}
        <aside className={`left-panel ${leftOpen ? "open" : "closed"}`} aria-hidden={!leftOpen}>
          <div className="left-panel-inner">
            <div className="left-panel-header">
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <img src="/selina-logo.png" alt="Selina" className="left-logo" onError={(e) => (e.target.style.display = "none")} />
                <div>
                  <div style={{ fontWeight: 800 }}>Selina</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>Portfolio & Bots</div>
                </div>
              </div>

              <button
                className="left-panel-toggle"
                aria-label={leftOpen ? "Collapse panel" : "Open panel"}
                onClick={toggleLeft}
              >
                {leftOpen ? "⟨" : "⟩"}
              </button>
            </div>

            <div className="left-panel-body">
              <div className="left-panel-nav">
                <button 
                  className={`left-nav-tab ${leftPanelTab === "portfolio" ? "active" : ""}`}
                  onClick={() => setLeftPanelTab("portfolio")}
                >
                  Portfolio
                </button>
                <button 
                  className={`left-nav-tab ${leftPanelTab === "bots" ? "active" : ""}`}
                  onClick={() => setLeftPanelTab("bots")}
                >
                  Bots
                </button>
              </div>

              <div className="left-panel-content">
                {leftPanelTab === "portfolio" && (
                  <div style={{ padding: 10 }}>
                    <PortfolioPanel positions={positions} currentPrices={currentPrices} />
                  </div>
                )}
                
                {leftPanelTab === "bots" && (
                  <div style={{ padding: 10 }}>
                    <BotsPanel 
                      asset={selectedAsset} 
                      bots={bots} 
                      onAddBot={addBot} 
                      onUpdateBot={updateBot} 
                      onRemoveBot={removeBot}
                      onTestBotTrade={handleTrade}
                      botSignals={botSignals}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Left handle */}
        <div
          className={`left-handle ${leftOpen ? "open" : "closed"}`}
          role="button"
          tabIndex={0}
          aria-label={leftOpen ? "Collapse left panel" : "Open left panel"}
          onClick={toggleLeft}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") toggleLeft();
          }}
          style={{ left: handleLeft }}
        >
          <div className="left-handle-inner">{leftOpen ? "«" : "»"}</div>
        </div>

        {/* Header */}
        <header className="app-header">
          <div className="header-left">
            <img src="/selina-logo.png" alt="Selina" className="logo" onError={(e) => (e.target.style.display = "none")} />
            <div>
              <h1 className="app-title">Selina Synthetic Trading App</h1>
              <div className="subtitle">Demo Margin Trading · Synthetic Assets</div>
            </div>
          </div>

          <div className="header-right header-summary">
            <div className="account-summary">
              <div className="summary-item">
                <div className="summary-label">Cash</div>
                  <div className="summary-value mono">{cashBalance != null ? formatNumber.format(cashBalance) : "—"}</div>
              </div>
              <div className="summary-item">
                <div className="summary-label">Equity</div>
                  <div className="summary-value mono">{equity != null ? formatNumber.format(equity) : "—"}</div>
              </div>
            </div>

            <div style={{ marginLeft: 12 }}>
              <WalletConnect
                account={account}
                setAccount={setAccount}
                setBalance={(b) => {
                  setCashBalance(typeof b === "string" ? Number(b) : b);
                }}
              />
            </div>

            <div style={{ marginLeft: 12 }}>
              {user ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="small-muted">Signed in as</span>
                  <span className="mono" title={user.email}>{user.email}</span>
                  <button className="btn small" onClick={async () => {
                    try {
                      await apiRequest('/logout', { method: 'POST' });
                    } catch {}
                    setAuthToken('');
                    setUser(null);
                  }}>Logout</button>
                </div>
              ) : (
                <div>
                  <button className="btn small" onClick={() => setShowLogin(v => !v)}>
                    {showLogin ? 'Close Login' : 'Login'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="app-main">
          <section className="panel chart-panel" aria-label="Chart panel">
            <div className="panel-header">
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <h2 className="panel-title">{selectedAsset}/Market Live Chart</h2>

                <select
                  value={selectedAsset}
                  onChange={(e) => setSelectedAsset(e.target.value)}
                  className="input asset-select"
                  title="Select asset"
                >
                  <option value="SEL">SEL (Selina)</option>
                  <option value="sBTC">sBTC (Synthetic BTC)</option>
                  <option value="sETH">sETH (Synthetic ETH)</option>
                  <option value="sGOLD">sGOLD (Gold)</option>
                  <option value="sEURUSD">sEURUSD (EUR / USD)</option>
                  <option value="sNIFTY">sNIFTY (Nifty 50)</option>
                </select>

                <select
                  value={chartType}
                  onChange={(e) => setChartType(e.target.value)}
                  className="input asset-select"
                  title="Select chart type"
                >
                  <option value="tradingview">TradingView Charts</option>
                  <option value="simple">Simple Chart</option>
                  <option value="apex">ApexCharts</option>
                </select>
              </div>

              <div className="panel-actions">
                <button className="btn small" onClick={() => alert("Chart controls not implemented")}>
                  Chart Controls
                </button>
            <div className="settings" style={{ display: 'inline-flex', gap: 8, alignItems: 'center', marginLeft: 8 }}>
              <label className="small-muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={verbose} onChange={(e) => setVerbose(e.target.checked)} /> Verbose Logs
              </label>
              <select className="input" value={pollingMode} onChange={(e) => setPollingMode(e.target.value)} title="Polling rate">
                <option value="auto">Auto</option>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
                {isSudo && (
                  <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                    <span className="small-muted">Sudo Mode</span>
                    <button
                      className="btn small ghost"
                      title={showAdmin ? 'Show Trading Chart' : 'Show Admin'}
                      onClick={() => setShowAdmin(v => !v)}
                    >
                      {showAdmin ? 'Chart' : 'Admin'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="panel-body">
              <Suspense fallback={<LoadingSkeleton type="chart" />}>
                {isSudo && showAdmin ? (
                  <Admin />
                ) : chartType === "tradingview" ? (
                  <TradingViewChart asset={selectedAsset} trades={trades} />
                ) : chartType === "simple" ? (
                  <SimpleChart asset={selectedAsset} />
                ) : (
                  <CandlestickChart asset={selectedAsset} trades={trades} />
                )}
              </Suspense>
            </div>
          </section>

          <aside className="panel side-panel" aria-label="Trade panel">
            <div className="panel-header">
              <h3 className="panel-title">Trade Panel</h3>
              <div className="small-muted">
                Wallet: {account ? <span className="mono">{account === "demo" ? "Demo Account" : `${String(account).slice(0, 6)}...${String(account).slice(-4)}`}</span> : <span className="muted">Not connected</span>}
              </div>
            </div>

            <div className="panel-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={liveTrading} onChange={(e) => setLiveTrading(e.target.checked)} />
                  Live Trading
                </label>
                {liveTrading && (
                  <div className="small-muted">Binance USDT: <span className="mono">{binanceBalance != null ? binanceBalance : '—'}</span>{binanceLastSync ? ` · ${binanceLastSync.toLocaleTimeString()}` : ''}</div>
                )}
              </div>
              <TradePanel asset={selectedAsset} balanceCash={liveTrading ? binanceBalance : cashBalance} equity={equity} onTrade={(t, a, p, e) => handleTrade(t, a, p, e)} />

              <div style={{ marginTop: 12 }}>
                <div className="small-muted">Cash: {liveTrading ? (binanceBalance ?? "—") : (cashBalance ?? "—")}</div>
                <div className="small-muted">Equity: {equity ?? "—"}</div>
                <div className="small-muted">Open positions: {(positions[selectedAsset] || []).length}</div>
              </div>

              <div style={{ marginTop: 12 }}>
                <Suspense fallback={<div className="small-muted">Loading history…</div>}>
                  <HistoryPanel 
                    hours={24} 
                    title="Last 24h Trades" 
                    isAdmin={user?.email === 'factscrying@gmail.com'} 
                  />
                </Suspense>
              </div>
            </div>
          </aside>
        </main>

        <div className="history-and-bots" style={{ padding: "0 18px 18px" }}>
          <section className="panel history-panel" style={{ flex: 1 }}>
            <div className="panel-header">
              <h3 className="panel-title">Trade History</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn small ghost"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(trades, null, 2));
                    alert("Copied history to clipboard");
                  }}
                >
                  Export
                </button>
                <button className="btn small danger" onClick={clearHistory}>
                  Clear
                </button>
              </div>
            </div>

            <div className="panel-body">
              {trades.length === 0 ? (
                <div className="no-trades">No trades yet. Execute a trade to populate history.</div>
              ) : (
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Asset</th>
                        <th>Amount</th>
                        <th>Price</th>
                        <th>Leverage</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deferredTrades.map((t) => (
                        <tr key={t.id}>
                          <td className={`trade-type ${t.type}`}>{t.type}</td>
                          <td>{t.asset}</td>
                          <td className="mono">{t.amount}</td>
                          <td>{t.price ? `$${t.price}` : "—"}</td>
                          <td>{t.leverage ? `${t.leverage}x` : "—"}</td>
                          <td className="mono small-muted">{t.time}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Bottom overlay positions panel */}
        <aside className={`bottom-panel ${bottomOpen ? "open" : "closed"}`} aria-hidden={!bottomOpen}>
          <div className="bottom-panel-inner">
            <div className="bottom-panel-header">
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ fontWeight: 800 }}>Open Positions</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{Object.keys(positions).reduce((s, a) => s + (positions[a] || []).length, 0)} total</div>
              </div>

              <button
                className="bottom-panel-toggle"
                aria-label={bottomOpen ? "Collapse positions" : "Open positions"}
                onClick={toggleBottom}
              >
                {bottomOpen ? "↓" : "↑"}
              </button>
            </div>

            <div className="bottom-panel-body">
              <div style={{ padding: 12 }}>
                <Suspense fallback={<div className="small-muted">Loading positions…</div>}>
                  <PositionsPanel positions={deferredPositions} currentPrices={currentPrices} onClosePosition={closePosition} onCloseAll={closeAllPositions} closingIds={closingIds} isClosingAll={isClosingAll} />
                </Suspense>
              </div>
            </div>
          </div>
        </aside>

        {/* Bottom handle */}
        <div
          className={`bottom-handle ${bottomOpen ? "open" : "closed"}`}
          role="button"
          tabIndex={0}
          aria-label={bottomOpen ? "Collapse positions panel" : "Open positions panel"}
          onClick={toggleBottom}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") toggleBottom();
          }}
        >
          <div className="bottom-handle-inner">{bottomOpen ? "▼" : "▲"}</div>
        </div>

        <footer className="app-footer" style={{ padding: "12px 18px" }}>
          <div>
            &copy; {new Date().getFullYear()} Selina Synthetic Trading App — Contract:
            <code className="mono" style={{ marginLeft: 8 }}>
              0xab69946664AAF7D1164FA2fcf4a2429e062f2178
            </code>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
});

App.displayName = 'App';

export default App;
