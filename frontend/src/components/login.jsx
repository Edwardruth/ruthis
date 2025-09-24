import React, { useState } from 'react';
import { apiRequest, setAuthToken } from '../services/api.js';

export default function Login({ onSuccess, fullScreen = false }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [mojoToken, setMojoToken] = useState('');
  const [regLoading, setRegLoading] = useState(false);
  const [regSuccess, setRegSuccess] = useState('');
  const [useOtp, setUseOtp] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPassword2, setRegPassword2] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      const payload = { 
        email: email.trim().toLowerCase(), 
        password: password 
      };
      
      console.log('Attempting login with:', { email: payload.email });
      const data = await apiRequest('/login', { method: 'POST', body: payload });
      
      console.log('Login response:', data);
      
      if (data?.token) {
        setAuthToken(data.token);
        console.log('Token saved, calling onSuccess');
        if (typeof onSuccess === 'function') {
          await onSuccess(data);
        }
      } else {
        throw new Error('No token received from server');
      }
    } catch (err) {
      console.error('Login error:', err);
      const errorMessage = err?.message || 'Login failed. Please check your credentials.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setRegSuccess('');
    setRegLoading(true);
    try {
      let data;
      if (useOtp) {
        if (!otpSent) {
          const res = await apiRequest('/otp/start', { method: 'POST', body: { email: email.trim() } });
          setOtpSent(true);
          const hint = res?.hint ? ` (Code: ${res.hint})` : '';
          setRegSuccess(`OTP sent to your email. Enter the code to verify.${hint}`);
          return;
        } else {
          const body = { email: email.trim(), otp: otpCode.trim(), password: regPassword, password_confirmation: regPassword2 };
          data = await apiRequest('/otp/verify', { method: 'POST', body });
        }
      } else {
        data = await apiRequest('/register/mojo', { method: 'POST', body: { mojo_access_token: mojoToken.trim() } });
      }
      setAuthToken(data?.token || '');
      setRegSuccess('Registration successful. You are now signed in.');
      if (typeof onSuccess === 'function') onSuccess(data);
      setTimeout(() => setShowRegister(false), 1000);
    } catch (err) {
      setError(err?.message || 'Registration failed');
    } finally {
      setRegLoading(false);
    }
  }

  const containerStyle = fullScreen
    ? { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 16 }
    : {};

  return (
    <div style={containerStyle} className={fullScreen ? 'glass-bg' : ''}>
      <form onSubmit={handleSubmit} className="panel glass-card" style={{ width: 380, maxWidth: '92vw' }}>
        <div className="panel-header" style={{ alignItems: 'flex-start', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/selina-logo.png" alt="Selina" className="logo" style={{ width: 32, height: 32, borderRadius: 8 }} onError={(e) => (e.target.style.display = 'none')} />
            <div>
              <h3 className="panel-title" style={{ margin: 0 }}>Welcome back</h3>
              <div className="small-muted">Sign in to continue</div>
            </div>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="small-muted">Email</span>
            <div className="input-wrap">
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoComplete="username"
              />
            </div>
          </label>

          <label style={{ display: 'grid', gap: 6 }}>
            <span className="small-muted">Password</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                style={{ flex: 1 }}
              />
              <button type="button" className="btn small ghost" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {error && (
            <div className="alert error">
              {error}
            </div>
          )}

          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>

          <div className="small-muted" style={{ textAlign: 'center' }}>
            Sudo can manage users; added users can sign in directly.
          </div>

          <div style={{ textAlign: 'center' }}>
            <button type="button" className="btn small ghost" onClick={() => setShowRegister(true)}>Register with Mojo</button>
          </div>
        </div>
      </form>

      {showRegister && (
        <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(2,6,23,0.6)', zIndex: 9999, padding: 16 }}>
          <div className="panel glass-card" style={{ width: 520, maxWidth: '96vw' }} role="dialog" aria-modal="true">
            <div className="panel-header">
              <h3 className="panel-title">Register</h3>
              <button type="button" className="btn small ghost" onClick={() => setShowRegister(false)}>Close</button>
            </div>
            <form onSubmit={handleRegister} className="panel-body" style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <span className="small-muted">Email</span>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className={`btn small ${useOtp ? '' : 'ghost'}`} onClick={() => { setUseOtp(true); setOtpSent(false); setRegSuccess(''); setError(''); }}>Email OTP</button>
                <button type="button" className={`btn small ${!useOtp ? '' : 'ghost'}`} onClick={() => { setUseOtp(false); setRegSuccess(''); setError(''); }}>Mojo Token</button>
              </div>

              {useOtp ? (
                otpSent ? (
                  <label style={{ display: 'grid', gap: 6 }}>
                    <span className="small-muted">Enter OTP</span>
                    <input className="input" type="text" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="6-digit code" required />
                  </label>
                ) : (
                  <div className="small-muted">We will send a one-time code to your email.</div>
                )
              ) : (
                <label style={{ display: 'grid', gap: 6 }}>
                  <span className="small-muted">Mojo Access Token</span>
                  <input className="input" type="text" value={mojoToken} onChange={(e) => setMojoToken(e.target.value)} placeholder="Paste Mojo access_token" required />
                </label>
              )}

              {useOtp && otpSent && (
                <>
                  <label style={{ display: 'grid', gap: 6 }}>
                    <span className="small-muted">Set Password</span>
                    <input className="input" type="password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Choose a strong password" required />
                  </label>
                  <label style={{ display: 'grid', gap: 6 }}>
                    <span className="small-muted">Confirm Password</span>
                    <input className="input" type="password" value={regPassword2} onChange={(e) => setRegPassword2(e.target.value)} placeholder="Re-enter password" required />
                  </label>
                </>
              )}

              {regSuccess && (
                <div className="alert" style={{ color: '#9ff3c5', background: 'rgba(16,185,129,0.08)', borderColor: 'rgba(16,185,129,0.18)' }}>{regSuccess}</div>
              )}

              {error && (
                <div className="alert error">{error}</div>
              )}

              <button className="btn" type="submit" disabled={regLoading}>{regLoading ? (useOtp ? (otpSent ? 'Verifying…' : 'Sending…') : 'Registering…') : (useOtp ? (otpSent ? 'Verify OTP' : 'Send OTP') : 'Register')}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
