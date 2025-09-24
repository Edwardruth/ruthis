import React, { useState, useEffect } from "react";
import { ethers } from "ethers";

/**
 * WalletConnect – MetaMask connector + persistent Demo account toggle
 *
 * Changes:
 * - Do not return early when demo is enabled so provider detection still runs.
 * - connectWallet now falls back to window.ethereum and creates a BrowserProvider if needed.
 */

const DEMO_KEY = "selina_demo";
const DEMO_CASH_KEY = "selina_demo_cash";

export default function WalletConnect({ account, setAccount, setBalance }) {
  const [provider, setProvider] = useState(null);
  const [chainName, setChainName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [demoCash, setDemoCash] = useState(() => {
    try {
      const v = localStorage.getItem(DEMO_CASH_KEY);
      return v ? Number(v) : 1000;
    } catch {
      return 1000;
    }
  });
  const [useDemo, setUseDemo] = useState(() => {
    try {
      return localStorage.getItem(DEMO_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Initialize provider & auto-reconnect; also handle persisted demo account on mount
  useEffect(() => {
    // If demo persisted, restore demo account (but DO NOT return early — still detect provider)
    if (useDemo) {
      setAccount("demo");
      if (setBalance) setBalance(Number(demoCash));
      // continue to detect provider below so user can switch to MetaMask without reload
    }

    if (!window.ethereum) {
      // no provider found — user can still use demo
      return;
    }

    const _provider = new ethers.BrowserProvider(window.ethereum);
    setProvider(_provider);

    (async () => {
      try {
        const accounts = await window.ethereum.request({ method: "eth_accounts" });
        if (accounts.length > 0) {
          setAccount(accounts[0]);
          await fetchChainName(_provider);
          if (setBalance) {
            const bal = await _provider.getBalance(accounts[0]);
            setBalance(ethers.formatEther(bal));
          }
        }
      } catch (err) {
        console.error(err);
      }
    })();

    const handleAccounts = async (accounts) => {
      if (accounts.length === 0) {
        setAccount(null);
        if (setBalance) setBalance(null);
      } else {
        setAccount(accounts[0]);
        if (setBalance) {
          try {
            const balance = await _provider.getBalance(accounts[0]);
            setBalance(ethers.formatEther(balance));
          } catch (err) {
            console.error("Failed to fetch balance:", err);
          }
        }
      }
    };

    const handleChainChanged = async () => {
      await fetchChainName(_provider);
    };

    window.ethereum.on("accountsChanged", handleAccounts);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      try {
        window.ethereum.removeEventListener && window.ethereum.removeEventListener("accountsChanged", handleAccounts);
        window.ethereum.removeEventListener && window.ethereum.removeEventListener("chainChanged", handleChainChanged);
      } catch (e) {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // persist useDemo/demoCash when changed
  useEffect(() => {
    try {
      localStorage.setItem(DEMO_KEY, useDemo ? "1" : "0");
      localStorage.setItem(DEMO_CASH_KEY, String(demoCash));
    } catch (e) {}
  }, [useDemo, demoCash]);

  const fetchChainName = async (_provider) => {
    try {
      const network = await _provider.getNetwork();
      const displayName = network.name && network.name !== "unknown" ? network.name : `Chain ${network.chainId}`;
      setChainName(displayName);
    } catch (err) {
      setError(`Network error: ${err.message}`);
    }
  };

  const connectWallet = async () => {
    setError("");
    setLoading(true);
    try {
      // Ensure a provider exists; if not, try to create one from window.ethereum
      let _provider = provider;
      if (!_provider) {
        if (!window.ethereum) throw new Error("No Ethereum provider found. Install MetaMask or another wallet extension.");
        _provider = new ethers.BrowserProvider(window.ethereum);
        setProvider(_provider);
      }

      // Use the provider to request accounts
      const accounts = await _provider.send("eth_requestAccounts", []);
      if (!accounts || accounts.length === 0) throw new Error("No accounts returned from provider");
      setAccount(accounts[0]);
      await fetchChainName(_provider);
      if (setBalance) {
        try {
          const balance = await _provider.getBalance(accounts[0]);
          setBalance(ethers.formatEther(balance));
        } catch (err) {
          console.error("Failed to fetch balance:", err);
        }
      }
      // if user connects real wallet, disable demo mode
      if (useDemo) setUseDemo(false);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  const toggleDemo = (enabled) => {
    setUseDemo(enabled);
    try {
      if (enabled) {
        setAccount("demo");
        if (setBalance) setBalance(Number(demoCash));
      } else {
        // disable demo: clear demo account but do not auto-connect wallet
        setAccount(null);
        if (setBalance) setBalance(null);
      }
    } catch (e) {}
  };

  const disconnectWallet = () => {
    setAccount(null);
    if (setBalance) setBalance(null);
    // keep demo choice intact
  };

  const shortenAddress = (addr) => (addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "");

  return (
    <div className="wallet-card">
      <div className="heading">
        <span>Connection</span>
        <span className="pill">Wallet</span>
      </div>

      {error && <p style={{ color: "#ff6b6b", fontWeight: 700, margin: "8px 0" }}>{error}</p>}

      {!account ? (
        <>
          <div className="wallet-actions" style={{ marginBottom: 10 }}>
            <button className="btn small gradient" style={{ opacity: loading ? 0.7 : 1 }} onClick={connectWallet} disabled={loading}>
              {loading ? "Connecting…" : "Connect MetaMask"}
            </button>

            <button className="btn small secondary" style={{ width: 140 }} onClick={() => toggleDemo(true)}>Use Demo</button>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              value={demoCash}
              onChange={(e) => setDemoCash(Number(e.target.value || 0))}
              className="input"
              style={{ width: 120 }}
              type="number"
              placeholder="Demo cash"
            />
            <div
              className={`toggle-switch ${useDemo ? 'on' : 'off'}`}
              role="switch"
              aria-checked={useDemo}
              onClick={() => toggleDemo(!useDemo)}
              title={useDemo ? 'Disable demo' : 'Enable demo'}
            >
              <div className="knob" />
            </div>
            <span className="small-muted">Demo</span>
          </div>
        </>
      ) : (
        <div style={{ textAlign: 'left', fontSize: '0.95rem', lineHeight: 1.4 }}>
          <p>
            <strong>Network:</strong> {chainName || "Demo / Detecting…"}
          </p>
          <p>
            <strong>Address:</strong> {account === "demo" ? "Demo Account" : shortenAddress(account)}
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn small danger" onClick={disconnectWallet}>
              Disconnect
            </button>
            {account === "demo" ? (
              <button
                className="btn small warning"
                onClick={() => {
                  const v = prompt("Set demo cash amount", String(demoCash));
                  if (v != null) {
                    const n = Number(v || 0);
                    setDemoCash(n);
                    if (setBalance) setBalance(n);
                  }
                }}
              >
                Edit Demo Cash
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

/* removed large inline style object; moved to CSS classes above for consistency */
