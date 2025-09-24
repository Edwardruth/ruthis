export function getAuthToken() {
  try {
    return localStorage.getItem('auth_token') || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem('auth_token', token);
    else localStorage.removeItem('auth_token');
  } catch {}
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, timeoutMs = 8000 } = {}) {
  const base = (import.meta?.env?.VITE_API_BASE || window?.__API_BASE__) || 'http://127.0.0.1:8000/api';
  const token = getAuthToken();
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        'Accept': 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    
    // Handle empty responses
    const text = await res.text();
    let data;
    
    try {
      data = text ? JSON.parse(text) : {};
    } catch (parseError) {
      console.warn('Failed to parse JSON response:', text);
      data = {};
    }
    
    if (!res.ok) {
      const msg = data?.message || data?.errors || `Request failed (${res.status})`;
      const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    
    return data;
  } catch (error) {
    console.error('API Request failed:', error);
    throw error;
  }
}

// Binance helpers
export async function getServerTime() {
  return apiRequest('/binance/time');
}

export async function getBinanceAccount(params = {}) {
  const search = new URLSearchParams(params).toString();
  return apiRequest(`/binance/account${search ? `?${search}` : ''}`);
}

export async function placeBinanceOrder(order) {
  return apiRequest('/binance/order', { method: 'POST', body: order });
}

export async function cancelBinanceOrder(payload) {
  // DELETE with body is less supported; use querystring
  const search = new URLSearchParams(payload).toString();
  return apiRequest(`/binance/order?${search}`, { method: 'DELETE' });
}