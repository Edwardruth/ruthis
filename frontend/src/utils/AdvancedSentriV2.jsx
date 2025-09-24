// AdvancedSentriV2.jsx
// Converted from advanced_sentri_v2.py -> React/JS (JSX) module
// This file exposes a default-exported React-friendly module object that
// implements the same functionality in plain JavaScript (no native numeric
// dependencies). It's intended for use inside a React app if you want to
// visualize or control SENTRI from the UI. The core algorithm is kept
// pure-JS so it can run in node or browser.

import React from "react";

// ---------------- Utilities (small linear algebra helper set) ----------------
const EPS = 1e-9;

function zeros(n, m = n) {
  return Array.from({ length: n }, () => Array.from({ length: m }, () => 0));
}
function eye(n) {
  const I = zeros(n);
  for (let i = 0; i < n; ++i) I[i][i] = 1;
  return I;
}
function cloneMat(A) {
  return A.map((r) => r.slice());
}
function addMat(A, B) {
  return A.map((r, i) => r.map((v, j) => v + B[i][j]));
}
function scaleEye(n, s) {
  const M = zeros(n);
  for (let i = 0; i < n; ++i) M[i][i] = s;
  return M;
}

// Simple Cholesky decomposition for symmetric positive-definite matrix A
// Returns lower-triangular L such that A = L * L^T
function cholesky(A, eps = EPS) {
  const n = A.length;
  // copy and regularize slightly
  const M = cloneMat(A);
  for (let i = 0; i < n; ++i) M[i][i] += eps;
  const L = zeros(n);
  for (let i = 0; i < n; ++i) {
    for (let j = 0; j <= i; ++j) {
      let s = M[i][j];
      for (let k = 0; k < j; ++k) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 0) throw new Error("Matrix not positive definite for Cholesky");
        L[i][j] = Math.sqrt(s);
      } else {
        L[i][j] = s / L[j][j];
      }
    }
  }
  return L;
}

// Solve L * Y = B where L is lower-triangular (n x n), B is n x m
function forwardSolve(L, B) {
  const n = L.length;
  const m = B[0].length;
  const Y = zeros(n, m);
  for (let j = 0; j < m; ++j) {
    for (let i = 0; i < n; ++i) {
      let s = B[i][j];
      for (let k = 0; k < i; ++k) s -= L[i][k] * Y[k][j];
      Y[i][j] = s / L[i][i];
    }
  }
  return Y;
}

function transpose(A) {
  return A[0].map((_, c) => A.map((r) => r[c]));
}

function matVecSubtractRowWise(vec, M) {
  // vec: 1 x d, M: m x d -> returns m x d where each row is vec - M[row]
  return M.map((r) => vec.map((v, i) => v - r[i]));
}

function l2normRowWise(M) {
  return M.map((r) => Math.sqrt(r.reduce((s, x) => s + x * x, 0)));
}

function sumAll(M) {
  return M.reduce((S, r) => S + r.reduce((s, v) => s + v, 0), 0);
}

// ---------------- Config ----------------
const defaultConfig = {
  n_coasts: 3,
  stagger: 10.0,
  coast_duration: 30.0,
  protect_alpha: 9.0,
  chi2_thresh: 16.0,
  cov_window: 300,
  ewma_alpha: 0.02,
  min_rolling_samples: 20,
  regularization_eps: 1e-8,
  vectorized_check: true,
};

// ---------------- FastCovEstimator (JS port) ----------------
class FastCovEstimator {
  constructor({ dim = 3, window = 300, ewma_alpha = 0.02 } = {}) {
    this.dim = dim;
    this.window = window;
    this.ewma_alpha = ewma_alpha;
    this.rolling = [];
    this.mean_ewma = Array(dim).fill(0);
    this.cov_ewma = eye(dim);
    this._cov_cache = eye(dim);
    this._dirty = true;
  }

  update(r_in) {
    const r = r_in.slice(0, this.dim).map((x) => +x);
    this.rolling.push(r);
    if (this.rolling.length > this.window) this.rolling.shift();
    const isZero = this.mean_ewma.every((v) => v === 0);
    if (isZero) {
      this.mean_ewma = r.slice();
      this.cov_ewma = eye(this.dim);
      this._dirty = true;
      return;
    }
    for (let i = 0; i < this.dim; ++i) {
      this.mean_ewma[i] = (1 - this.ewma_alpha) * this.mean_ewma[i] + this.ewma_alpha * r[i];
    }
    const diff = r.map((v, i) => v - this.mean_ewma[i]);
    // update cov_ewma = (1-alpha)*cov + alpha * diff*diff^T
    for (let i = 0; i < this.dim; ++i) {
      for (let j = 0; j < this.dim; ++j) {
        this.cov_ewma[i][j] = (1 - this.ewma_alpha) * this.cov_ewma[i][j] + this.ewma_alpha * diff[i] * diff[j];
      }
    }
    this._dirty = true;
  }

  get_cov() {
    if (!this._dirty) return this._cov_cache;
    if (this.rolling.length >= Math.max(10, Math.floor(0.1 * this.window))) {
      // compute sample covariance
      const R = this.rolling; // array of rows
      const m = Array(this.dim).fill(0);
      for (let i = 0; i < R.length; ++i) for (let j = 0; j < this.dim; ++j) m[j] += R[i][j];
      for (let j = 0; j < this.dim; ++j) m[j] /= R.length;
      const X = zeros(this.dim);
      // compute X^T X / (n-1)
      const Sigma = zeros(this.dim);
      for (let i = 0; i < R.length; ++i) {
        const row = R[i].map((v, idx) => v - m[idx]);
        for (let a = 0; a < this.dim; ++a) {
          for (let b = 0; b < this.dim; ++b) {
            Sigma[a][b] += row[a] * row[b];
          }
        }
      }
      const denom = Math.max(1, R.length - 1);
      for (let a = 0; a < this.dim; ++a) for (let b = 0; b < this.dim; ++b) Sigma[a][b] /= denom;
      this._cov_cache = addMat(Sigma, scaleEye(this.dim, 1e-9));
    } else {
      this._cov_cache = addMat(this.cov_ewma, scaleEye(this.dim, 1e-9));
    }
    this._dirty = false;
    return this._cov_cache;
  }
}

// ---------------- CoastedSolution ----------------
class CoastedSolution {
  constructor(start_time, init_pos, init_vel, duration) {
    this.start_time = +start_time;
    this.init_pos = init_pos.slice();
    this.init_vel = init_vel.slice();
    this.duration = +duration;
    this.active = true;
  }
  position_at(t, propagator) {
    const dt = t - this.start_time;
    if (dt < 0 || dt > this.duration) {
      this.active = false;
      return null;
    }
    return propagator(this.init_pos, this.init_vel, dt);
  }
}

// ---------------- Default propagator ----------------
function defaultPropagator(pos0, vel0, dt) {
  return pos0.map((p, i) => p + vel0[i] * dt);
}

// ---------------- AdvancedSentriV2 ----------------
class AdvancedSentriV2Core {
  constructor(config = {}, propagator = defaultPropagator) {
    this.cfg = { ...defaultConfig, ...config };
    this.propagator = propagator;
    this.coasts = [];
    this.cov_est = new FastCovEstimator({ dim: 3, window: this.cfg.cov_window, ewma_alpha: this.cfg.ewma_alpha });
    this.trusted = false;
    this._last_cholesky = null;
    this._last_cov_hash = null;
    this.parity_P = null;
    this.metrics = { alarms: 0, checks: 0, last_alarm_time: null };
  }

  enable_parity(H) {
    // build parity P = I - H H^+
    // naive pseudoinverse via SVD would be heavy; for demo we compute pinv via numeric library absence fallback
    // attempt: use transpose(H) * inv(H * H^T)
    try {
      const Ht = transpose(H);
      // compute H * H^T (m x m)
      const m = H.length;
      const S = zeros(m);
      for (let i = 0; i < m; ++i) for (let j = 0; j < m; ++j) {
        let s = 0;
        for (let k = 0; k < H[0].length; ++k) s += H[i][k] * H[j][k];
        S[i][j] = s;
      }
      // invert S (small); naive Gauss-Jordan
      const Sinv = invertMatrix(S);
      const Hpinv = multiplyMatMat(Ht, Sinv);
      this.parity_P = subtractMat(eye(H.length), multiplyMatMat(H, Hpinv));
    } catch (e) {
      // fallback: leave parity disabled
      this.parity_P = null;
    }
  }

  initialize_coasts(now, master_pos, master_vel) {
    this.coasts = [];
    for (let i = 0; i < this.cfg.n_coasts; ++i) {
      const st = now + i * this.cfg.stagger;
      this.coasts.push(new CoastedSolution(st, master_pos.slice(), master_vel.slice(), this.cfg.coast_duration));
    }
    console.info(`Initialized ${this.coasts.length} coasts`);
  }

  feed_trusted_sample(master_pos, coast_pos) {
    const r = master_pos.map((v, i) => v - coast_pos[i]);
    this.cov_est.update(r);
    this._invalidate_cholesky();
  }

  _invalidate_cholesky() {
    this._last_cholesky = null;
    this._last_cov_hash = null;
  }

  _get_cholesky() {
    const cov = this.cov_est.get_cov();
    const cov_hash = sumAll(cov) + cov.reduce((s, r, i) => s + r[i], 0);
    if (this._last_cholesky == null || this._last_cov_hash !== cov_hash) {
      try {
        this._last_cholesky = cholesky(cov, this.cfg.regularization_eps);
      } catch (e) {
        // stronger regularization
        this._last_cholesky = cholesky(addMat(cov, scaleEye(cov.length, this.cfg.regularization_eps * 1000.0)), this.cfg.regularization_eps);
      }
      this._last_cov_hash = cov_hash;
    }
    return [this._last_cholesky, cov];
  }

  compute_B(cov) {
    // B = sqrt(protect_alpha * trace(cov))
    const tr = cov.reduce((s, r, i) => s + r[i], 0);
    return Math.sqrt(this.cfg.protect_alpha * tr);
  }

  check_once(now, master_pos) {
    this.metrics.checks += 1;
    const active_coasts = this.coasts.filter((c) => c.active && now >= c.start_time);
    if (active_coasts.length === 0) return [false, { reason: "no_active_coasts" }];
    const [L, cov] = this._get_cholesky();
    const B = this.compute_B(cov);
    const masters = master_pos.slice();
    const coast_positions = [];
    for (const c of active_coasts) {
      const pos_c = c.position_at(now, this.propagator);
      coast_positions.push(pos_c);
    }
    // residuals: master - coast
    const R = matVecSubtractRowWise(masters, coast_positions);
    // parity handling skipped for simplicity (left as exercise)

    // Mahalanobis squared distances using L: solve L y = r^T (for each r)
    // Build B matrix where columns are r^T
    const Rt = transpose(R); // d x M
    const Y = forwardSolve(L, Rt); // d x M
    const d2s = Array(Y[0].length).fill(0).map((_, col) => {
      let s = 0;
      for (let i = 0; i < Y.length; ++i) s += Y[i][col] * Y[i][col];
      return s;
    });
    const norms = l2normRowWise(R);
    const triggered_mask = d2s.map((d2, i) => d2 > this.cfg.chi2_thresh || norms[i] > B);
    const idxs = triggered_mask.map((v, i) => (v ? i : -1)).filter((v) => v >= 0);
    const diagnostics = { coasts_checked: active_coasts.length, d2s, norms, B };
    if (idxs.length > 0) {
      const i0 = idxs[0];
      const coast_idx = this.coasts.indexOf(active_coasts[i0]);
      const reason = `coast#${coast_idx} triggered (d2=${Number(d2s[i0]).toFixed(2)}, norm=${Number(norms[i0]).toFixed(2)}, B=${Number(B).toFixed(2)})`;
      this.metrics.alarms += 1;
      this.metrics.last_alarm_time = Date.now() / 1000.0;
      console.warn(reason);
      return [true, { reason, diag: diagnostics, coast: coast_idx }];
    }
    return [false, { reason: "ok", diag: diagnostics }];
  }

  // async loop: fetchMasterPos may be async or sync function
  async run_loop(fetchMasterPos, interval = 0.5, on_alarm = null, runtime_seconds = null) {
    const start = Date.now() / 1000.0;
    while (true) {
      const now = Date.now() / 1000.0;
      if (runtime_seconds && now - start > runtime_seconds) break;
      const master = await maybeAwait(fetchMasterPos());
      const [triggered, payload] = this.check_once(now, master);
      if (triggered) {
        if (on_alarm) {
          try {
            on_alarm(payload);
          } catch (e) {
            console.error("on_alarm handler failed", e);
          }
        } else {
          console.warn("SENTRI Alarm:", payload.reason);
        }
      }
      // sleep
      await new Promise((res) => setTimeout(res, Math.max(0, interval * 1000)));
    }
  }
}

// ---------------- small numeric helpers used above ----------------
function multiplyMatMat(A, B) {
  const n = A.length, p = B[0].length, m = B.length;
  const C = zeros(n, p);
  for (let i = 0; i < n; ++i) for (let j = 0; j < p; ++j) {
    let s = 0;
    for (let k = 0; k < m; ++k) s += A[i][k] * B[k][j];
    C[i][j] = s;
  }
  return C;
}
function subtractMat(A, B) { return A.map((r, i) => r.map((v, j) => v - B[i][j])); }

// naive matrix inversion (Gauss-Jordan) for small matrices
function invertMatrix(A) {
  const n = A.length;
  const M = A.map((r) => r.slice());
  const Inv = eye(n);
  for (let i = 0; i < n; ++i) {
    // find pivot
    let piv = i;
    for (let r = i; r < n; ++r) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    if (Math.abs(M[piv][i]) < 1e-12) throw new Error("Singular matrix");
    [M[i], M[piv]] = [M[piv], M[i]];
    [Inv[i], Inv[piv]] = [Inv[piv], Inv[i]];
    const diag = M[i][i];
    for (let j = 0; j < n; ++j) { M[i][j] /= diag; Inv[i][j] /= diag; }
    for (let r = 0; r < n; ++r) if (r !== i) {
      const factor = M[r][i];
      for (let c = 0; c < n; ++c) { M[r][c] -= factor * M[i][c]; Inv[r][c] -= factor * Inv[i][c]; }
    }
  }
  return Inv;
}

async function maybeAwait(x) { if (x && typeof x.then === "function") return await x; return x; }

// ---------------- Simplified SENTRI signal for trading integration ----------------
export function sentriSignal(prices, config = {}) {
  // Simplified version that works with price arrays for trading signals
  // Returns -1 (sell), 0 (hold), 1 (buy) based on spoofing detection
  
  if (!prices || prices.length < 20) return 0;
  
  const sentri = new AdvancedSentriV2Core({
    n_coasts: 3,
    stagger: 5.0,
    coast_duration: 15.0,
    protect_alpha: 6.0,
    chi2_thresh: 12.0,
    cov_window: Math.min(100, prices.length),
    ewma_alpha: 0.05,
    ...config
  });
  
  // Initialize with recent price data
  const recentPrices = prices.slice(-20);
  const masterPos = [recentPrices[recentPrices.length - 1], 0, 0]; // Use price as primary dimension
  
  // Feed some historical data for covariance estimation
  for (let i = 1; i < recentPrices.length; i++) {
    const master = [recentPrices[i], 0, 0];
    const coast = [recentPrices[i-1], 0, 0];
    sentri.feed_trusted_sample(master, coast);
  }
  
  // Initialize coasts
  const now = Date.now() / 1000.0;
  const masterVel = [0, 0, 0];
  sentri.initialize_coasts(now, masterPos, masterVel);
  
  // Check for spoofing
  const [triggered, payload] = sentri.check_once(now, masterPos);
  
  if (triggered) {
    // If spoofing detected, return opposite signal to protect against manipulation
    const recentChange = recentPrices[recentPrices.length - 1] - recentPrices[recentPrices.length - 2];
    return recentChange > 0 ? -1 : 1; // Counter-trend signal when spoofing detected
  }
  
  return 0; // No spoofing detected, neutral signal
}

export default AdvancedSentriV2Core;
