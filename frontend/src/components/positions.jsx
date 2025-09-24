import React, { useMemo, useState } from "react";
import ConfirmModal from "./confirmModal.jsx";

/**
 * PositionsPanel (updated)
 *
 * Props:
 * - positions: { [asset]: Array<position> }
 * - currentPrices: { [asset]: price }
 * - onClosePosition(asset, positionId)
 *
 * Adds confirmation modal and small UI polish.
 */

function PositionsPanelInner({ positions = {}, currentPrices = {}, onClosePosition, onCloseAll, closingIds = new Set(), isClosingAll = false }) {
  const [confirm, setConfirm] = useState({ open: false, asset: null, posId: null });
  const [closeAllConfirm, setCloseAllConfirm] = useState({ open: false });
  const [activeTab, setActiveTab] = useState("all");

  const assets = Object.keys(positions);

  // Filter positions based on active tab
  const getFilteredPositions = () => {
    const allPositions = [];
    assets.forEach(asset => {
      (positions[asset] || []).forEach(pos => {
        allPositions.push({ ...pos, asset });
      });
    });

    switch (activeTab) {
      case "profitable":
        return allPositions.filter(pos => {
          const price = currentPrices[pos.asset] ?? pos.entryPrice;
          const unrealized = pos.side === "LONG" ? (price - pos.entryPrice) * pos.amount : (pos.entryPrice - price) * pos.amount;
          return unrealized > 0;
        });
      case "losing":
        return allPositions.filter(pos => {
          const price = currentPrices[pos.asset] ?? pos.entryPrice;
          const unrealized = pos.side === "LONG" ? (price - pos.entryPrice) * pos.amount : (pos.entryPrice - price) * pos.amount;
          return unrealized < 0;
        });
      case "long":
        return allPositions.filter(pos => pos.side === "LONG");
      case "short":
        return allPositions.filter(pos => pos.side === "SHORT");
      default:
        return allPositions;
    }
  };

  const openCloseConfirm = (asset, pos) => {
    setConfirm({ open: true, asset, posId: pos.id, pos });
  };

  const doClose = () => {
    if (!confirm.open) return;
    onClosePosition(confirm.asset, confirm.posId);
    setConfirm({ open: false, asset: null, posId: null });
  };

  const doCloseAll = () => {
    if (!closeAllConfirm.open) return;
    onCloseAll();
    setCloseAllConfirm({ open: false });
  };

  const openCloseAllConfirm = () => {
    const totalPositions = Object.keys(positions).reduce((s, a) => s + (positions[a] || []).length, 0);
    if (totalPositions === 0) return;
    setCloseAllConfirm({ open: true });
  };

  const renderPosition = (pos, asset) => {
    const price = currentPrices[asset] ?? pos.entryPrice;
    const notional = pos.amount * pos.entryPrice;
    const margin = notional / pos.leverage;
    const unrealized = pos.side === "LONG" ? (price - pos.entryPrice) * pos.amount : (pos.entryPrice - price) * pos.amount;
    const pnl = Number(unrealized.toFixed(8));
    return (
      <div key={pos.id} className="position-row" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div style={{ fontWeight: 800 }}>{asset}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{pos.side}</div>
          </div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>
            Amount: <span className="mono">{pos.amount}</span> · Entry: <span className="mono">{pos.entryPrice}</span>
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>Opened: <span className="mono">{pos.openedAt}</span></div>
        </div>

        <div style={{ textAlign: "right", minWidth: 140 }}>
          <div style={{ fontWeight: 800 }}>
            {pnl >= 0 ? <span style={{ color: "var(--positive)" }}>+{pnl}</span> : <span style={{ color: "var(--negative)" }}>{pnl}</span>}
          </div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>Margin: <span className="mono">{Number(margin.toFixed(8))}</span></div>
          <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn small ghost" disabled={closingIds.has(pos.id)} onClick={() => openCloseConfirm(asset, pos)}>
              {closingIds.has(pos.id) ? (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className="spinner tiny" /> Closing...</span>) : 'Close'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const filteredPositions = useMemo(() => getFilteredPositions(), [positions, currentPrices, activeTab, assets.join(',')]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Navigation tabs */}
      <div className="positions-nav">
        <button 
          className={`positions-nav-tab ${activeTab === "all" ? "active" : ""}`}
          onClick={() => setActiveTab("all")}
        >
          All
        </button>
        <button 
          className={`positions-nav-tab ${activeTab === "profitable" ? "active" : ""}`}
          onClick={() => setActiveTab("profitable")}
        >
          Profitable
        </button>
        <button 
          className={`positions-nav-tab ${activeTab === "losing" ? "active" : ""}`}
          onClick={() => setActiveTab("losing")}
        >
          Losing
        </button>
        <button 
          className={`positions-nav-tab ${activeTab === "long" ? "active" : ""}`}
          onClick={() => setActiveTab("long")}
        >
          Long
        </button>
        <button 
          className={`positions-nav-tab ${activeTab === "short" ? "active" : ""}`}
          onClick={() => setActiveTab("short")}
        >
          Short
        </button>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontWeight: 800 }}>Open Positions</div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>
            {filteredPositions.length === 0 ? "No positions" : `${filteredPositions.length} ${activeTab === "all" ? "total" : activeTab}`}
          </div>
          {Object.keys(positions).reduce((s, a) => s + (positions[a] || []).length, 0) > 0 && (
            <button 
              className="btn small danger" 
              onClick={openCloseAllConfirm}
              disabled={isClosingAll}
              style={{ fontSize: 12, padding: "4px 8px" }}
            >
              {isClosingAll ? (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className="spinner tiny" /> Closing All...</span>) : 'Close All'}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filteredPositions.length === 0 ? (
          <div style={{ color: "var(--muted)" }}>
            {assets.length === 0 ? "You have no open positions." : `No ${activeTab} positions found.`}
          </div>
        ) : (
          filteredPositions.map((pos) => renderPosition(pos, pos.asset))
        )}
      </div>

      <ConfirmModal
        open={confirm.open}
        title="Close Position?"
        confirmLabel="Close Position"
        onConfirm={doClose}
        onCancel={() => setConfirm({ open: false, asset: null, posId: null })}
      >
        {confirm.open && (
          <div>
            <div style={{ marginBottom: 8 }}>Close position on <strong>{confirm.asset}</strong></div>
            <div style={{ color: "var(--muted)" }}>This will realize PnL and return margin + PnL to your cash balance.</div>
          </div>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={closeAllConfirm.open}
        title="Close All Positions?"
        confirmLabel="Close All Positions"
        onConfirm={doCloseAll}
        onCancel={() => setCloseAllConfirm({ open: false })}
      >
        {closeAllConfirm.open && (
          <div>
            <div style={{ marginBottom: 8 }}>Close <strong>{Object.keys(positions).reduce((s, a) => s + (positions[a] || []).length, 0)}</strong> open positions</div>
            <div style={{ color: "var(--muted)" }}>This will realize all PnL and return all margins + PnL to your cash balance.</div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}

export default React.memo(PositionsPanelInner);