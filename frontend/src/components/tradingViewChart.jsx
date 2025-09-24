import React, { useEffect, useState, useRef } from "react";

const MARKET_CONFIG = {
  sBTC: {
    symbol: "BTCUSDT",
    name: "Bitcoin",
    exchange: "Binance",
    marketHours: "24/7",
    color: "#f7931a",
    tradingViewSymbol: "BINANCE:BTCUSDT"
  },
  sETH: {
    symbol: "ETHUSDT",
    name: "Ethereum",
    exchange: "Binance",
    marketHours: "24/7",
    color: "#627eea",
    tradingViewSymbol: "BINANCE:ETHUSDT"
  },
  sGOLD: {
    symbol: "XAUUSD",
    name: "Gold",
    exchange: "Forex",
    marketHours: "Mon-Fri 00:00-21:00 UTC",
    color: "#ffd700",
    tradingViewSymbol: "OANDA:XAUUSD"
  },
  sEURUSD: {
    symbol: "EURUSD",
    name: "EUR/USD",
    exchange: "Forex",
    marketHours: "Mon-Fri 00:00-21:00 UTC",
    color: "#1e40af",
    tradingViewSymbol: "OANDA:EURUSD"
  },
  sNIFTY: {
    symbol: "NIFTY50",
    name: "Nifty 50",
    exchange: "NSE",
    marketHours: "Mon-Fri 09:15-15:30 IST",
    color: "#059669",
    tradingViewSymbol: "NSE:NIFTY50"
  }
};

function getMarketStatus(asset) {
  const config = MARKET_CONFIG[asset];
  if (!config) return { isOpen: true, reason: "Unknown asset" };

  const now = new Date();
  const dayOfWeek = now.toLocaleDateString("en-US", { weekday: "long" });

  if (config.marketHours === "24/7") {
    return { isOpen: true, reason: "Market is open 24/7" };
  }

  if (dayOfWeek === "Saturday" || dayOfWeek === "Sunday") {
    return {
      isOpen: false,
      reason: `${config.name} market is closed on ${dayOfWeek}`,
      nextOpen: "Monday"
    };
  }

  if (asset === "sGOLD" || asset === "sEURUSD") {
    const utcHour = now.getUTCHours();
    if (utcHour >= 0 && utcHour < 21) {
      return { isOpen: true, reason: "Forex market is open" };
    } else {
      return {
        isOpen: false,
        reason: `${config.name} market is closed (opens at 00:00 UTC)`,
        nextOpen: "00:00 UTC"
      };
    }
  }

  if (asset === "sNIFTY") {
    const istTime = new Date(
      now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    );
    const hour = istTime.getHours();
    const minute = istTime.getMinutes();
    const timeInMinutes = hour * 60 + minute;

    const openTime = 9 * 60 + 15;
    const closeTime = 15 * 60 + 30;

    if (timeInMinutes >= openTime && timeInMinutes <= closeTime) {
      return { isOpen: true, reason: "NSE market is open" };
    } else {
      return {
        isOpen: false,
        reason: `${config.name} market is closed (opens at 09:15 IST)`,
        nextOpen: "09:15 IST"
      };
    }
  }

  return { isOpen: true, reason: "Market status unknown" };
}

export default function TradingViewChart({ asset = "sBTC", trades = [] }) {
  const [marketStatus, setMarketStatus] = useState({ isOpen: true, reason: "" });
  const [currentPrice, setCurrentPrice] = useState(null);
  const [priceChange, setPriceChange] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chartKey, setChartKey] = useState(0);

  const widgetRef = useRef(null);
  const wrapperRef = useRef(null);
  const widgetNodeRef = useRef(null); // <-- dedicated child node for TradingView

  const config = MARKET_CONFIG[asset];

  // Force remount when asset changes
  useEffect(() => {
    setChartKey(prev => prev + 1);
  }, [asset]);

  // Initialize TradingView widget (attaches to the child div rendered in JSX)
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const containerId = `tradingview_widget_${asset}_${chartKey}`;

    const initializeWidget = () => {
      if (!isMounted || !widgetNodeRef.current) return;

      try {
        if (window.TradingView && typeof window.TradingView.widget === "function") {
          // If there's an existing widget object, try to remove it cleanly first
          if (widgetRef.current && typeof widgetRef.current.remove === "function") {
            try {
              widgetRef.current.remove();
            } catch (e) {
              console.warn("Error removing previous TradingView widget (ignored):", e);
            }
            widgetRef.current = null;
          }

          // Ensure the target div has the id expected by the widget
          widgetNodeRef.current.id = containerId;

          // Create the widget (TradingView will render inside the div React owns)
          widgetRef.current = new window.TradingView.widget({
            autosize: true,
            symbol: config.tradingViewSymbol,
            interval: "5",
            timezone: "Etc/UTC",
            theme: "dark",
            style: "1",
            locale: "en",
            toolbar_bg: "#1e293b",
            enable_publishing: false,
            allow_symbol_change: true,
            container_id: containerId,
            studies: [],
            drawings_access: { type: 'black', tools: [ { name: 'Trend Line' } ] }
          });

          if (isMounted) {
            setIsLoading(false);
            setError(null);
          }
        } else {
          if (isMounted) {
            setError("Failed to load TradingView widget");
            setIsLoading(false);
          }
        }
      } catch (e) {
        console.error("Error initializing TradingView widget:", e);
        if (isMounted) {
          setError("Failed to initialize TradingView widget");
          setIsLoading(false);
        }
      }
    };

    // Load script only if necessary
    if (window.TradingView) {
      // small delay so TradingView has time to act reliably
      setTimeout(initializeWidget, 200);
    } else {
      if (!document.querySelector('script[src="https://s3.tradingview.com/tv.js"]')) {
        const script = document.createElement("script");
        script.src = "https://s3.tradingview.com/tv.js";
        script.async = true;
        script.onload = () => {
          if (isMounted) setTimeout(initializeWidget, 200);
        };
        script.onerror = () => {
          if (isMounted) {
            setError("Failed to load TradingView widget script");
            setIsLoading(false);
          }
        };
        try {
          document.head.appendChild(script);
        } catch (e) {
          console.error("Error appending script:", e);
          if (isMounted) {
            setError("Failed to load chart script");
            setIsLoading(false);
          }
        }
      } else {
        setTimeout(initializeWidget, 200);
      }
    }

    // cleanup for this effect: remove widget (but do NOT imperatively remove DOM nodes React owns)
    return () => {
      isMounted = false;
      if (widgetRef.current) {
        try {
          if (typeof widgetRef.current.remove === "function") {
            widgetRef.current.remove();
          }
        } catch (e) {
          // swallow errors - they can arise if the widget already removed/mutated DOM
          console.warn("Error removing TradingView widget during cleanup (ignored):", e);
        }
        widgetRef.current = null;
      }
    };
  }, [asset, config.tradingViewSymbol, chartKey]);

  // Market status updater
  useEffect(() => {
    const updateStatus = () => {
      const status = getMarketStatus(asset);
      setMarketStatus(status);
    };
    updateStatus();
    const interval = setInterval(updateStatus, 60000);
    return () => clearInterval(interval);
  }, [asset]);

  // Full unmount cleanup: ensure widget removed but avoid DOM manipulations
  useEffect(() => {
    return () => {
      if (widgetRef.current) {
        try {
          if (typeof widgetRef.current.remove === "function") {
            widgetRef.current.remove();
          }
        } catch (e) {
          console.warn("Error removing TradingView widget on unmount (ignored):", e);
        }
        widgetRef.current = null;
      }
    };
  }, []);

  // Create TradingView-like markers using a simple overlay since native marks API is not public.
  const markers = (trades || [])
    .filter((t) => t && t.asset === asset && (t.type === 'BUY' || t.type === 'SELL' || t.type === 'CLOSE'))
    .slice(0, 20);

  return (
    <div
      style={{
        padding: "1rem",
        background: "#0b0c10",
        borderRadius: 8,
        border: "1px solid #1e293b"
      }}
      ref={wrapperRef}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1rem",
          padding: "0.75rem",
          background: "#1e293b",
          borderRadius: 6
        }}
      >
        <div>
          <h3 style={{ margin: 0, color: "#e6edf3" }}>
            {config?.name || asset} ({config?.symbol || asset})
          </h3>
          <div style={{ fontSize: "0.9rem", color: "#94a3b8" }}>
            {config?.exchange || "Unknown"} • {config?.marketHours || "Unknown hours"}
          </div>
        </div>

        <div style={{ textAlign: "right" }}>
          {currentPrice && (
            <div
              style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#e6edf3" }}
            >
              ${currentPrice.toFixed(asset === "sEURUSD" ? 4 : 2)}
            </div>
          )}
          {priceChange !== 0 && (
            <div
              style={{
                color: priceChange >= 0 ? "#10b981" : "#ef4444",
                fontSize: "0.9rem"
              }}
            >
              {priceChange >= 0 ? "+" : ""}
              {priceChange.toFixed(2)}%
            </div>
          )}
        </div>
      </div>

      {/* Market Status */}
      <div
        style={{
          marginBottom: "1rem",
          padding: "0.75rem",
          borderRadius: 6,
          background: marketStatus.isOpen ? "#065f46" : "#7f1d1d",
          border: `1px solid ${marketStatus.isOpen ? "#10b981" : "#ef4444"}`
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            color: marketStatus.isOpen ? "#10b981" : "#ef4444"
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: marketStatus.isOpen ? "#10b981" : "#ef4444"
            }}
          />
          <span style={{ fontWeight: "bold" }}>
            {marketStatus.isOpen ? "MARKET OPEN" : "MARKET CLOSED"}
          </span>
        </div>
        <div
          style={{ fontSize: "0.9rem", color: "#94a3b8", marginTop: "0.25rem" }}
        >
          {marketStatus.reason}
          {marketStatus.nextOpen && <div>Next open: {marketStatus.nextOpen}</div>}
        </div>
      </div>

      {/* TradingView Chart Container */
      }
      <div
        style={{
          height: 400,
          borderRadius: 6,
          border: "1px solid #374151",
          background: "#1e293b",
          position: "relative",
          overflow: "hidden"
        }}
      >
        {/* This child div is created by React and is the only node TradingView should render into.
            Do NOT imperatively append/remove DOM nodes inside this container. */}
        <div
          id={`tradingview_widget_${asset}_${chartKey}`}
          ref={widgetNodeRef}
          style={{ width: "100%", height: "100%" }}
        />

        {/* Lightweight trade markers panel (right-top) */}
        {!isLoading && !error && markers.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              background: 'rgba(2,6,12,0.6)',
              border: '1px solid #334155',
              borderRadius: 6,
              padding: '6px 8px',
              maxHeight: 140,
              overflowY: 'auto',
              fontSize: 12,
              color: '#cbd5e1'
            }}
          >
            {markers.map((m, i) => (
              <div key={i} className={m.ts && (Date.now() - m.ts < 3000) ? 'marker-animate' : ''} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '2px 0', transition: 'transform 200ms ease, opacity 200ms ease' }}>
                <div style={{ width: 6, height: 6, borderRadius: 9999, background: m.type === 'BUY' ? '#10b981' : m.type === 'SELL' ? '#ef4444' : '#eab308' }} />
                <div style={{ fontWeight: 700, color: m.type === 'BUY' ? '#10b981' : m.type === 'SELL' ? '#ef4444' : '#eab308' }}>{m.type}</div>
                <div className="mono">{typeof m.price === 'number' ? m.price.toFixed(2) : m.price ?? ''}</div>
                <div style={{ opacity: 0.7 }}>{m.time || ''}</div>
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#94a3b8",
              fontSize: "1.1rem",
              background: "rgba(7, 10, 12, 0.35)"
            }}
          >
            <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>⏳</div>
            Loading {config?.name || asset} chart...
          </div>
        )}
        {error && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "1rem",
              background: "#7f1d1d",
              borderRadius: 8,
              border: "1px solid #ef4444",
              color: "#fca5a5"
            }}
          >
            <div style={{ textAlign: "center" }}>
              <h3 style={{ color: "#ef4444", margin: 0 }}>Chart Error</h3>
              <p>{error}</p>
              <button
                onClick={() => {
                  setError(null);
                  setIsLoading(true);
                  setChartKey(prev => prev + 1);
                }}
                style={{
                  background: "#ef4444",
                  color: "white",
                  border: "none",
                  padding: "0.5rem 1rem",
                  borderRadius: 4,
                  cursor: "pointer"
                }}
              >
                Retry
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Trade Markers */}
      {trades && trades.length > 0 && (
        <div
          style={{
            marginTop: "1rem",
            padding: "0.75rem",
            background: "#1e293b",
            borderRadius: 6,
            fontSize: "0.9rem",
            color: "#94a3b8"
          }}
        >
          <div
            style={{
              fontWeight: "bold",
              marginBottom: "0.5rem",
              color: "#e6edf3"
            }}
          >
            Recent Trades ({trades.filter((t) => t.asset === asset).length})
          </div>
          {trades
            .filter((trade) => trade.asset === asset)
            .slice(0, 3)
            .map((trade, index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "0.25rem 0",
                  borderBottom: index < 2 ? "1px solid #374151" : "none"
                }}
              >
                <span
                  style={{
                    color: trade.type === "BUY" ? "#10b981" : "#ef4444",
                    fontWeight: "bold"
                  }}
                >
                  {trade.type}
                </span>
                <span>${trade.price?.toFixed(2) || "N/A"}</span>
                <span style={{ fontSize: "0.8rem", opacity: 0.7 }}>{trade.time}</span>
              </div>
            ))}
        </div>
      )}

      {/* Info */}
      <div
        style={{
          marginTop: "1rem",
          padding: "0.75rem",
          background: "#1e293b",
          borderRadius: 6,
          fontSize: "0.9rem",
          color: "#94a3b8"
        }}
      >
        <strong>TradingView Charts</strong> • Live data for {config?.name || asset} •{" "}
        {marketStatus.isOpen ? " Real-time updates" : " Market closed"} •{" "}
        {trades?.length || 0} trade markers
      </div>
    </div>
  );
}
