import { bus } from './bus.js';

const MAX_ITEMS = Number(process.env.HISTORY_MAX_ITEMS || 100);
const recent = [];

function push(item) {
  recent.push({ ...item, ts: item.ts || Date.now() });
  while (recent.length > MAX_ITEMS) recent.shift();
}

export function getRecent(limit = 20) {
  const n = Math.max(1, Math.min(Number(limit) || 20, MAX_ITEMS));
  return recent.slice(-n).reverse();
}

export function initHistory(logger) {
  // Capture local order intents
  bus.on('orders.open_many', (evt) => {
    push({ source: 'local', ...evt });
    logger?.debug?.({ count: Array.isArray(evt.orders) ? evt.orders.length : 0 }, 'history: captured local open_many');
  });
  bus.on('orders.close_all', (evt) => {
    push({ source: 'local', ...evt });
    logger?.debug?.({}, 'history: captured local close_all');
  });
  // Capture from Redis channels relayed to bus
  bus.on('redis.orders', (evt) => {
    push({ source: 'redis', ...evt });
    logger?.debug?.({ type: evt?.type }, 'history: captured redis orders');
  });
  bus.on('redis.order-events', (evt) => {
    push({ source: 'redis', ...evt });
    logger?.debug?.({ type: evt?.type }, 'history: captured redis order-events');
  });
}

export function addManual(entry) { push(entry); }


